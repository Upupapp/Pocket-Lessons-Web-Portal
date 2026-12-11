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
      start(e.data.doc, e.data.me);
    });
    parent.postMessage({ type: 'ready' }, location.origin);
  } else start(null, null);

  function start(DOC, MEINFO) {
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  // AHA's level lists ("📊 Data Validation"): reading (TaRL Reading and Pagbasa) and numeracy.
  const READ_LEVELS = ['Beginner', 'Letter', 'Word', 'Paragraph', 'Short Story', 'Short Story w/ Comprehension'];
  const NUM_LEVELS = ['Beginner', '1-Digit Recognition', '2-Digit Recognition', 'Subtraction', 'Division', 'Word Problem'];
  let LEVELS = READ_LEVELS;
  const ROUND = { bl: 'Baseline', ml: 'Midline', el: 'Endline' };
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
      s.futureDates = [];
      s.meta = metaFor(k, s);
      splitDates(s);
      if (s.today < 0 && s.meta.days.includes(weekday(TODAY))) setDates(s, fullDates(s).concat([TODAY]));
    }
    return { v: 3, secs, cdt: JSON.parse(JSON.stringify(RAW.cdt || [])), history: JSON.parse(JSON.stringify(RAW.history || [])), tab: Object.keys(secs)[0], view: 'list', day: TODAY };
  }
  let S = null;
  if (DS !== 'server') { try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; } }
  if (!S || S.v !== 3 || S.day !== TODAY) S = fresh(); // a new day starts from the file again
  S.history = S.history || [];
  S.part = S.part === 'lev' ? 'lev' : 'att'; // a class sheet's two views: Attendance, or Levels & anecdotes
  // The tracker as the server keeps it: every class's dates (with those still to come), the CDT list, the history.
  function toDoc() {
    const sections = {};
    for (const [k, s] of Object.entries(S.secs)) {
      sections[k] = {
        name: s.name, teacher: s.teacher, dates: fullDates(s), ...(s.days ? { days: s.days } : {}),
        // Linked to a class in Pocket Lessons (Plan 02): each row is a child enrolled in it.
        ...(s.classId ? { classId: s.classId } : {}),
        rows: s.rows.map((r) => ({
          sur: r.sur, first: r.first, mi: r.mi, marks: fullMarks(s, r), notes: r.notes, bl: r.bl, ml: r.ml, el: r.el, anec: r.anec,
          ...(r.joined ? { joined: r.joined } : {}), ...(r.left ? { left: r.left } : {}), ...(r.lid ? { lid: r.lid } : {}),
        })),
      };
    }
    return { center: RAW.center || '', program: RAW.program || '', source: RAW.source || '', asOf: RAW.asOf || '', unused: RAW.unused || [], sections, cdt: S.cdt, history: S.history };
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
  if (DS === 'server') {
    // After a save: the children the server matched or made for the rows of linked class sheets (same rows, same order).
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'lids') return;
      for (const [k, list] of Object.entries(e.data.lids || {})) {
        const s = S.secs[k];
        if (!s || !Array.isArray(list) || list.length !== s.rows.length) continue;
        s.rows.forEach((r, i) => { if (list[i]) r.lid = list[i]; });
      }
      lastDoc = JSON.stringify(toDoc());
    });
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'status') return;
      const el = $('#saveState');
      el.textContent = e.data.text; el.className = `sync ${e.data.state || ''}`; el.hidden = false;
    });
  }

  // ------------------------------------------------------------------ undo, redo and the change history
  const UNDO = [], REDO = [];
  const snapshot = () => JSON.stringify({ secs: S.secs, cdt: S.cdt });
  function restore(text) {
    const o = JSON.parse(text);
    S.secs = o.secs; S.cdt = o.cdt;
    if (!S.secs[S.tab] && !['sum', 'cdt', 'hist'].includes(S.tab)) S.tab = Object.keys(S.secs)[0];
  }
  function log(what, cls = '', extra = {}) {
    S.history.unshift({ at: new Date().toISOString(), by: ME, cls, what, ...extra });
    if (S.history.length > 2000) S.history.length = 2000;
  }
  /** Every change goes through here: it can be undone, it is written in the history, and it is saved. */
  function change(label, cls, fn, opts = {}) {
    const before = snapshot();
    if (fn() === false) return false;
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
  const leftOf = (r) => r.left || (r.ml === 'Dropped' ? TODAY : '');
  const inClass = (r, iso) => (!r.joined || iso >= r.joined) && (!leftOf(r) || iso < leftOf(r));
  const dropped = (r) => !!leftOf(r) && leftOf(r) <= TODAY;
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
    && ['bl', 'ml', 'el'].every((f) => !r[f] || r[f] === 'No Assessment' || r[f] === 'Dropped');
  function streak(s, r) { // absences in a row, counting only class days that have marks
    let n = 0;
    for (let k = s.dates.length - 1; k >= 0; k--) {
      const st = colState(s, k), m = r.marks[k];
      if (st === 'cancelled' || st === 'blank' || (st === 'today' && m === '.') || !inClass(r, s.dates[k])) continue;
      if (m === 'A') n++; else break;
    }
    return n;
  }
  // AHA's progress formulas: the levels moved between two rounds, and the result.
  function prog(r, a, b) {
    if (r[a] === 'Dropped' || r[b] === 'Dropped') return ['N/A', 'Not Applicable'];
    const ia = LEVELS.indexOf(r[a]), ib = LEVELS.indexOf(r[b]);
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
  const nameCols = () => (compact() ? [30, 132] : [38, 124, 132, 40]);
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
    const sk = streak(s, r), lo = leftOf(r), gone = dropped(r);
    const flag = !withFlags ? (gone ? '<span class="pill pill-grey">Dropped</span>' : '')
      : gone ? '<span class="pill pill-grey">Dropped</span>' : lo ? `<span class="pill pill-grey">Leaves ${short(lo)}</span>`
        : r.joined && r.joined > TODAY ? `<span class="pill pill-grey">From ${short(r.joined)}</span>` : sk >= 3 ? `<span class="pill pill-red">${sk} in a row</span>` : '';
    const selF = (f) => (SEL && SEL.r === i && SEL.f === f ? ' sel' : '');
    const edf = (f) => ` data-r="${i}" data-f="${f}" title="Click to correct"`;
    const no = fzCell(0, 'no', i + 1, 'td', ` data-row="${i}" title="Achiever details: name, joining, Dropped"`);
    if (compact()) return no + fzCell(1, 'nm', `${esc(r.sur)}, ${esc(r.first)}${flag}`, 'td', ` data-row="${i}"`);
    return no + fzCell(1, `nm ed${selF('sur')}`, esc(r.sur), 'td', edf('sur')) + fzCell(2, `nm ed${selF('first')}`, esc(r.first) + flag, 'td', edf('first'))
      + fzCell(3, `mi ed${selF('mi')}`, esc(r.mi), 'td', edf('mi'));
  }

  function renderAtt(s) {
    const n = s.dates.length, NW = nameCols(), st = s.dates.map((_, k) => colState(s, k));
    const ms = (k) => k > 0 && ymd(s.dates[k])[1] !== ymd(s.dates[k - 1])[1];
    const cc = (k) => `${st[k] === 'cancelled' ? 'cx' : ''}${ms(k) ? ' mstart' : ''}${st[k] === 'today' ? ' today' : ''}${st[k] === 'blank' ? ' nr' : ''}`;
    const widths = s.dates.map((_, k) => (st[k] === 'cancelled' ? CXW : DW));

    let band = fzCell(0, 'grp', "Achiever's Name", 'th', '', NW.length);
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
      ? `<tr class="addrow">${fzCell(0, 'addc', `<button data-act="add">${ic('plus')}Add achiever</button>`, 'td', '', NW.length)}<td colspan="${n + 3}"></td></tr>` : '';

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

  function lvCell(v) {
    const k = LEVELS.indexOf(v);
    if (k >= 0) return `<span class="lv"><i style="background:${LVHEX[k]}"></i><span>${esc(v)}</span></span>`;
    if (v === 'Dropped') return '<span class="lv drop"><i></i><span>Dropped</span></span>';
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
  function renderLev(s) {
    const NW = nameCols(), all = fullDates(s), startMonth = all.length ? MON[ymd(all[0])[1] - 1] : 'July'; // the baseline is taken when the class starts
    const LVW = 178, PGW = 184, ANW = 290;
    const PAIRS = [['bl', 'ml', 'BL – ML', 'Baseline to Midline'], ['ml', 'el', 'ML – EL', 'Midline to Endline'], ['bl', 'el', 'BL – EL', 'the whole year']];
    const band = fzCell(0, 'grp', "Achiever's Name", 'th', '', NW.length) + '<th colspan="2" class="grp mstart">Attendance</th>'
      + '<th colspan="3" class="grp mstart">Learning level</th><th colspan="3" class="grp mstart">Learning progress</th><th class="mstart"></th><th class="fill"></th>';
    const cols = nameHead() + '<th class="l2 mstart">No. of days<br>present</th><th class="l2">Equivalent<br>percentage</th>'
      + `<th class="lh mstart" id="blHead">Baseline<small>${startMonth}</small></th><th class="lh">Midline<small>November</small></th><th class="lh">Endline<small>usually in March</small></th>`
      + PAIRS.map(([, , t, sub], j) => `<th class="lh${j === 0 ? ' mstart' : ''}">${t}<small>${sub}</small></th>`).join('')
      + '<th class="lh mstart">Anecdote</th><th class="fill"></th>';
    const body = s.rows.map((r, i) => {
      const gone = dropped(r), selF = (f) => (SEL && SEL.r === i && SEL.f === f ? ' sel' : '');
      const dn = den(s, r), v = dn ? (pres(r) / dn) * 100 : 0;
      let tr = nameRow(s, r, i, false);
      tr += `<td class="calc mstart">${pres(r)}<span class="of"> / ${dn}</span></td><td class="calc">${dn ? `<span class="${gone ? 'c-faint' : rateCls(v)}">${pct2(v)}</span>` : '<span class="c-faint">—</span>'}</td>`;
      tr += ['bl', 'ml', 'el'].map((f, j) => `<td class="lvc ed${j === 0 ? ' mstart' : ''}${selF(f)}" data-r="${i}" data-f="${f}" title="${ROUND[f]}: click, or type 1 to ${LEVELS.length}">${lvCell(r[f])}</td>`).join('');
      tr += PAIRS.map(([a, b], j) => `<td class="pgc${j === 0 ? ' mstart' : ''}">${pgCell(prog(r, a, b))}</td>`).join('');
      tr += `<td class="an ed mstart${selF('anec')}${r.anec ? '' : ' empty'}" data-r="${i}" data-f="anec" title="${esc(r.anec || 'Click to add an anecdote')}">${r.anec ? esc(r.anec) : 'Add an anecdote'}</td><td class="fill"></td>`;
      return `<tr${gone ? ' class="gone"' : ''}>${tr}</tr>`;
    }).join('');
    const totalP = s.rows.reduce((a, r) => a + pres(r), 0), sumDen = s.rows.reduce((a, r) => a + den(s, r), 0), secRate = sumDen ? (totalP / sumDen) * 100 : 0;
    const rec = (f) => `${s.rows.filter((r) => LEVELS.includes(r[f])).length} of ${s.rows.filter((r) => r[f] !== 'Dropped').length} recorded`;
    const moved = (a, b) => {
      const x = [0, 0, 0];
      for (const r of s.rows) { const p = prog(r, a, b); if (p && p[1] !== 'Not Applicable') x[+p[0] > 0 ? 0 : +p[0] === 0 ? 1 : 2]++; }
      return x[0] + x[1] + x[2] ? `${x[0]} up · ${x[1]} kept${x[2] ? ` · ${x[2]} down` : ''}` : '<span class="c-faint">—</span>';
    };
    const foot = `<tr>${fzCell(0, 'lab', 'This class', 'td', '', NW.length)}<td class="mstart">${totalP}</td><td><span class="${rateCls(secRate)}">${pct2(secRate)}</span></td>`
      + ['bl', 'ml', 'el'].map((f, j) => `<td class="lvt${j === 0 ? ' mstart' : ''}">${rec(f)}</td>`).join('')
      + PAIRS.map(([a, b], j) => `<td class="lvt${j === 0 ? ' mstart' : ''}">${moved(a, b)}</td>`).join('') + '<td class="mstart"></td><td class="fill"></td></tr>';
    const widths = NW.concat(RW, [LVW, LVW, LVW, PGW, PGW, PGW, ANW]);
    return `<table class="grid lev" style="width:${widths.reduce((a, b) => a + b, 0)}px"><colgroup>${widths.map((w) => `<col style="width:${w}px">`).join('')}<col></colgroup>
      <thead><tr class="mband">${band}</tr><tr class="cols">${cols}</tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
  }

  // ------------------------------------------------------------------ phone list (today's class)
  function renderList() {
    const s = sec();
    const sw = '<div class="pseg"><button class="on" data-act="list" aria-pressed="true">Today\'s list</button><button data-act="sheet" aria-pressed="false">Sheet</button></div>';
    const add = s.rows.length < MAX_ROWS ? `<button class="btn sm" data-act="add">${ic('plus')}Add achiever</button>` : '';
    const none = (title, text) => `<div class="plist">${sw}<div class="pcard pempty"><b>${title}</b>${text}<br><button class="btn" data-act="sheet">Open the sheet</button></div></div>`;
    if (s.today < 0) return none('No class today', `${esc(s.name)} meets ${esc(s.meta.label || 'on its class days')}.`);
    if (cancelledOn(s, s.today)) return none('No class today', `Today's class for ${esc(s.name)} is cancelled (in the CDT).`);
    const k = s.today, left = toMark(s) - marked(s), nOut = s.rows.filter(dropped).length;
    const P = colCount(s, k, 'P'), E = colCount(s, k, 'E'), A = colCount(s, k, 'A');
    const rows = s.rows.map((r, i) => {
      const m = r.marks[k], out = !inClass(r, TODAY), note = r.notes[k], sk = streak(s, r);
      const sub = dropped(r) ? 'Dropped · not on today\'s list' : out ? `In the class from ${short(r.joined)}` : note ? note.split('\n')[0] : sk >= 3 ? `${sk} absences in a row` : '';
      const word = { P: 'Present', E: 'Excused', A: 'Absent' };
      return `<div class="prow${out ? ' left' : ''}"><span class="no" data-row="${i}">${i + 1}</span><div class="who" data-row="${i}"><b>${esc(fullName(r))}</b>${sub ? `<span class="${m === 'A' || (!out && !note) ? 'bad' : ''}">${esc(sub)}</span>` : ''}</div>
        <div class="pea">${['P', 'E', 'A'].map((x) => `<button class="${x}${m === x ? ' on' : ''}${m === x && note ? ' nt' : ''}" data-pea="${x}" data-r="${i}" ${out ? 'disabled' : ''} aria-pressed="${m === x}" aria-label="${word[x]}: ${esc(fullName(r))}">${x}</button>`).join('')}</div></div>`;
    }).join('');
    const seg = (n, color) => (n ? `<i style="flex:${n};background:${color}"></i>` : '');
    return `<div class="plist">${sw}
      <div class="pcard sess"><h3>Session ${k + 1} · ${dayName(TODAY)}, ${short(TODAY)}</h3><div class="m">${[schedText(s), `${toMark(s)} achiever${toMark(s) === 1 ? '' : 's'}`, nOut ? `${nOut} dropped` : ''].filter(Boolean).map(esc).join(' · ')}</div>
        <div class="pbar" aria-hidden="true">${seg(P, 'var(--good)')}${seg(E, '#d9a93a')}${seg(A, 'var(--bad)')}${seg(left, 'transparent')}</div>
        <div class="counts"><span class="pill pill-good">${P} present</span><span class="pill pill-sun">${E} excused</span><span class="pill pill-red">${A} absent</span><span class="pill pill-grey">${left} not yet</span></div></div>
      <div class="pcard lbox">${rows}</div>${add}</div>
      <div class="pfoot"><div class="t"><b>${left ? `${left} not marked yet` : 'Everyone is marked'}</b>${left ? 'Tap P, E or A for each child' : `Session ${k + 1} is fully marked.`}</div><button class="btn primary" data-act="fill" ${left ? '' : 'disabled'}>Fill the rest with P</button></div>`;
  }

  // ------------------------------------------------------------------ summary sheet (all classes)
  function renderSummary() {
    const keys = Object.keys(S.secs);
    let tP = 0, tE = 0, tA = 0, tDen = 0, tN = 0, tHi = 0;
    const att = keys.map((k) => {
      const s = S.secs[k], P = s.rows.reduce((a, r) => a + pres(r), 0);
      const E = s.rows.reduce((a, r) => a + [...r.marks].filter((x) => x === 'E').length, 0), A = s.rows.reduce((a, r) => a + [...r.marks].filter((x) => x === 'A').length, 0);
      const D = s.rows.reduce((a, r) => a + den(s, r), 0), rate = D ? (P / D) * 100 : 0;
      const n = enrolledNow(s), hi = s.rows.filter((r) => inClass(r, TODAY) && den(s, r) && (pres(r) / den(s, r)) * 100 >= 75).length;
      tP += P; tE += E; tA += A; tDen += D; tN += n; tHi += hi;
      const held = heldCount(s) + (s.today >= 0 && marked(s) ? 1 : 0), blank = blankPast(s).length;
      return `<tr><td class="l"><b>${esc(s.name)}</b></td><td class="l">${esc(s.teacher)}</td><td class="l">${esc(schedText(s))}</td><td>${n}</td><td>${held}${blank ? ` <span class="pill pill-sun" title="Class days with a date but no marks yet">+${blank} not marked</span>` : ''}</td>
        <td class="P">${P}</td><td class="E">${E}</td><td class="A">${A}</td><td class="l">${rateBar(rate)}</td><td>${hi} of ${n}</td></tr>`;
    }).join('');
    const tRate = tDen ? (tP / tDen) * 100 : 0;
    const F3 = ['bl', 'ml', 'el'];
    const lvTot = { bl: Array(8).fill(0), ml: Array(8).fill(0), el: Array(8).fill(0) };
    const lv = keys.map((k) => F3.map((f, j) => {
      const s = S.secs[k], row = [...LEVELS.map((l) => s.rows.filter((r) => r[f] === l).length), s.rows.filter((r) => r[f] === 'No Assessment').length, s.rows.filter((r) => r[f] === 'Dropped').length];
      row.forEach((v, i) => { lvTot[f][i] += v; });
      return `<tr>${j === 0 ? `<td class="l" rowspan="3"><b>${esc(s.name)}</b></td>` : ''}<td class="l">${ROUND[f]}</td>${row.map((v) => `<td>${v || '<span class="c-faint">0</span>'}</td>`).join('')}<td><b>${row.reduce((a, b) => a + b, 0)}</b></td></tr>`;
    }).join('')).join('');
    const pr = keys.map((k) => {
      const c = [0, 0, 0, 0];
      for (const r of S.secs[k].rows) { const p = prog(r, 'bl', 'ml'); if (!p || p[1] === 'Not Applicable') c[3]++; else c[p[1].startsWith('↑') ? 0 : p[1].startsWith('→') ? 1 : 2]++; }
      return c;
    });
    const prTot = [0, 1, 2, 3].map((i) => pr.reduce((a, c) => a + c[i], 0));
    const nOut = keys.reduce((a, k) => a + S.secs[k].rows.filter(dropped).length, 0);
    const made = S.cdt.filter((c) => c.status === 'Done').length;
    const unused = RAW.unused || [];
    const unusedText = unused.length ? ` · ${unused.length > 1 ? `${unused[0]} to ${unused[unused.length - 1]} are` : `${unused[0]} is`} not used` : '';
    const lvHead = (l, n) => `<th><span class="lvh"><i style="background:${LVHEX[n]}"></i>${esc(l)}</span></th>`;
    return `<div class="page">
      <div class="sumhead"><h2>Attendance &amp; Assessment Summary</h2><p>All ${keys.length} class${keys.length === 1 ? '' : 'es'} of ${esc(RAW.program)} at ${esc(RAW.center)} · worked out from the class sheets${esc(unusedText)}</p></div>
      <div class="card glance">
        <div><div class="v">${tN}</div><div class="k">achievers in ${keys.length} class${keys.length === 1 ? '' : 'es'}${nOut ? ` · ${nOut} dropped` : ''}</div></div>
        <div><div class="v">${tDen ? pct2(tRate) : '—'}</div><div class="k">attendance · present ÷ enrolled</div></div>
        <div><div class="v">${prTot[0]} <small>of ${prTot[0] + prTot[1] + prTot[2]}</small></div><div class="k">moved up a level, Baseline → Midline</div></div>
        <div><div class="v">${S.cdt.length}</div><div class="k">class${S.cdt.length === 1 ? '' : 'es'} cancelled (CDT)${S.cdt.length ? ` · ${made} made up` : ''}</div></div>
      </div>
      <section class="card tcard"><div class="tc-h"><h3>Attendance</h3><p>Rates are present ÷ enrolled achievers, over the class days that have marks (AHA's answer: ÷ enrolled, not ÷ 50).</p></div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Class</th><th class="l">Teacher</th><th class="l">Schedule</th><th>Achievers</th><th>Sessions marked</th><th>P</th><th>E</th><th>A</th><th class="l">Attendance rate</th><th>Achievers at 75% or more</th></tr></thead><tbody>${att}
        <tr class="tot"><td class="l" colspan="3">${esc(RAW.center)} · ${esc(RAW.program)}</td><td>${tN}</td><td></td><td class="P">${tP}</td><td class="E">${tE}</td><td class="A">${tA}</td><td class="l">${rateBar(tRate)}</td><td>${tHi} of ${tN}</td></tr></tbody></table></div></section>
      <section class="card tcard"><div class="tc-h"><h3>Learning levels</h3><p>Baseline, Midline and Endline (usually in March), in each class.</p></div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Class</th><th class="l">Assessment</th>${LEVELS.map(lvHead).join('')}<th>No Assessment</th><th>Dropped</th><th>Total</th></tr></thead><tbody>${lv}
        ${F3.map((f, j) => `<tr class="tot">${j === 0 ? '<td class="l" rowspan="3">TOTAL</td>' : ''}<td class="l">${ROUND[f]}</td>${lvTot[f].map((v) => `<td>${v}</td>`).join('')}<td>${lvTot[f].reduce((a, b) => a + b, 0)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card tcard"><div class="tc-h"><h3>Progress status · Baseline to Midline</h3><p>How many achievers moved up, stayed or moved down a level.</p></div>
        <div class="tscroll"><table class="st"><thead><tr><th class="l">Class</th><th><span class="pg up">${ic('up')}Increased</span></th><th><span class="pg kept">${ic('right')}Retained</span></th><th><span class="pg down">${ic('dn')}Decreased</span></th><th>Not Applicable</th></tr></thead><tbody>
        ${keys.map((k, i) => `<tr><td class="l"><b>${esc(S.secs[k].name)}</b></td>${pr[i].map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}
        <tr class="tot"><td class="l">TOTAL</td>${prTot.map((v) => `<td>${v}</td>`).join('')}</tr></tbody></table></div></section></div>`;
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
    $('#tabs').innerHTML = `<div class="tabs" role="tablist">${tabBtn('sum', 'Summary', 'Summary', null, 'chart')}${tabBtn('cdt', 'Class disruptions (CDT)', 'CDT', S.cdt.length, 'calx')}</div>`
      + `<span class="tab-sep"></span><div class="tabs" role="tablist">${secs}</div><span class="tab-sep"></span><div class="tabs" role="tablist">${tabBtn('hist', 'Change history', 'History', null, 'hist')}</div>`
      + `<div class="tools">${undoTools}<button class="tool" data-act="keys" title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">${ic('keys')}</button></div>`;
  }
  // The class's own heading above its sheet: name, schedule, teacher, today's progress and the sheet's controls.
  function sheetHead(s, todayOpen) {
    const n = enrolledNow(s), nOut = s.rows.filter(dropped).length, att = S.part !== 'lev', small = compact();
    const meta = [schedText(s), teacherText(s.teacher), `${n} achiever${n === 1 ? '' : 's'}${nOut ? ` · ${nOut} dropped` : ''}`].filter(Boolean).map(esc).join('<span class="dot"></span>');
    const left = todayOpen ? toMark(s) - marked(s) : 0, blank = blankPast(s);
    const status = todayOpen
      ? (left ? `<span class="pill pill-teal">${ic('mark')}Today · ${marked(s)} of ${toMark(s)} marked</span>` : `<span class="pill pill-good">${ic('check')}Today · all ${toMark(s)} marked</span>`)
      : `<span class="pill pill-grey">${s.today >= 0 ? 'Today: no class (CDT)' : `No class today${s.meta.label ? ` · ${esc(s.meta.label)}` : ''}`}</span>`;
    const fill = todayOpen && left && att && !small ? `<button class="btn sm" data-act="fill" title="Fill the rest with P (F)">${ic('check')}Fill the rest with P</button>` : '';
    const gap = blank.length && att ? `<button class="pill pill-sun" data-go="blank" title="Class days with a date but no marks yet: click to go to the first one">${ic('warn')}${blank.length} earlier session${blank.length > 1 ? 's' : ''} not marked</button>` : '';
    const sw = small ? '<span class="seg"><button data-act="list" aria-pressed="false">Today\'s list</button><button class="on" data-act="sheet" aria-pressed="true">Sheet</button></span>' : '';
    const part = `<span class="seg" role="group" aria-label="Sheet view"><button class="${att ? 'on' : ''}" data-part="att" aria-pressed="${att}">Attendance</button>`
      + `<button class="${att ? '' : 'on'}" data-part="lev" aria-pressed="${!att}" title="Levels &amp; anecdotes (L)">${small ? 'Levels' : 'Levels &amp; anecdotes'}</button></span>`;
    const months = [...new Set(s.dates.map((d) => ymd(d)[1]))];
    const go = att && s.dates.length ? `<label class="select" title="Go to a month, or to today (T)">${ic('cal')}<select id="goSel" aria-label="Go to"><option value="">Go to…</option>`
      + `${s.today >= 0 ? '<option value="today">Today</option>' : ''}${months.map((m) => `<option value="m${m}">${MON[m - 1]}</option>`).join('')}`
      + `${blank.length ? '<option value="blank">First session not marked</option>' : ''}</select>${ic('down')}</label>` : '';
    return `<div class="sh-l"><div class="sh-title">${esc(s.name)}</div><div class="sh-meta">${meta}</div></div>
      <div class="sh-r">${sw}${status}${fill}${gap}${part}${go}<button class="btn sm" data-act="class" title="Class name, teacher and class days" aria-label="Class details">${ic('sliders')}<span class="lbl">Class details</span></button></div>`;
  }
  // The key under the sheet: what the marks and colours mean, and how to type.
  function legendHtml() {
    if (S.part === 'lev') {
      return `<span class="it"><span class="pg up">${ic('up')}+1</span>Moved up a level</span><span class="it"><span class="pg kept">${ic('right')}0</span>Retained</span>`
        + `<span class="it"><span class="pg down">${ic('dn')}−1</span>Moved down</span><span class="it"><span class="lv none">—</span>No Assessment</span><span class="it"><span class="sw calc"></span>Fills itself in</span>`
        + `<span class="r"><span class="it">Click a level, or type <kbd>1</kbd>–<kbd>${LEVELS.length}</kbd> · <kbd>0</kbd> No Assessment · <kbd>D</kbd> Dropped</span></span>`;
    }
    return '<span class="it"><b class="m P">P</b>Present</span><span class="it"><b class="m E">E</b>Excused</span><span class="it"><b class="m A">A</b>Absent</span>'
      + '<span class="it"><span class="ndot"></span>Has a reason or note</span><span class="it"><span class="sw nr"></span>Not marked yet</span>'
      + '<span class="it"><span class="sw hatch"></span>No class (in the CDT)</span><span class="it"><span class="sw calc"></span>Fills itself in</span>'
      + '<span class="r"><span class="it">Type <kbd>P</kbd> <kbd>E</kbd> <kbd>A</kbd> · <kbd>Enter</kbd> goes down · <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes</span></span>';
  }
  function render(keepScroll = true) {
    hideFloating();
    const body = $('#body'), sx = body.scrollLeft, sy = body.scrollTop;
    const s = isSection() ? sec() : null;
    $('#crumb').innerHTML = `Trackers › ${esc(RAW.program)} › <b>${s ? esc(s.name) : { sum: 'Summary', cdt: 'CDT', hist: 'Change history' }[S.tab] || ''}</b>`;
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
    body.innerHTML = s ? (listMode ? renderList() : S.part === 'lev' ? renderLev(s) : renderAtt(s)) : S.tab === 'sum' ? renderSummary() : S.tab === 'hist' ? renderHistory() : renderCdt();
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
    if (SEL && (p === 'lev' ? SEL.k != null : FIELDS.includes(SEL.f))) SEL = null;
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
      ${m === 'A' && after >= 3 ? `<div class="flag">${ic('warn')}<div><b>Follow up with the family.</b> This is ${esc(r.first)}'s ${ord(after)} absence in a row.</div></div>` : ''}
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
      if (marks[j] === 'A') n++; else break;
    }
    return n;
  }

  // ------------------------------------------------------------------ levels, names and anecdotes
  function levelMenu(cell, i, f = 'ml') {
    hideFloating();
    const r = sec().rows[i];
    const m = document.createElement('div');
    m.className = 'menu';
    m.setAttribute('role', 'menu');
    const sub = [f !== 'bl' && LEVELS.includes(r.bl) ? `Baseline: ${esc(r.bl)}` : '', `type 1 to ${LEVELS.length}`].filter(Boolean).join(' · ');
    m.innerHTML = `<div class="mh"><b>${ROUND[f]} · ${esc(fullName(r))}</b><span>${sub}</span></div>`
      + LEVELS.map((l, n) => `<button class="mi${r[f] === l ? ' on' : ''}" data-l="${esc(l)}" role="menuitem"><span class="lv"><i style="background:${LVHEX[n]}"></i></span><span class="tx">${esc(l)}</span>`
        + `${f !== 'bl' && r.bl === l ? '<span class="tag">Baseline</span>' : ''}<kbd>${n + 1}</kbd></button>`).join('')
      + `<div class="sep"></div><button class="mi mute${r[f] === 'No Assessment' ? ' on' : ''}" data-l="No Assessment" role="menuitem"><span class="lv none"><i></i></span><span class="tx">No Assessment</span><kbd>0</kbd></button>`
      + (f !== 'bl' ? `<button class="mi mute${r[f] === 'Dropped' ? ' on' : ''}" data-l="Dropped" role="menuitem"><span class="lv drop"><i></i></span><span class="tx">Dropped</span><kbd>D</kbd></button>` : '');
    document.body.appendChild(m); floating.push(m);
    place(m, cell, 'right');
    m.addEventListener('click', (e) => {
      const b = e.target.closest('[data-l]');
      if (!b) return;
      hideFloating();
      setLevel(i, f, b.dataset.l);
    });
  }
  function setLevel(i, f, v) {
    const s = sec(), r = s.rows[i], old = r[f];
    if (old === v) return;
    change(`${fullName(r)}: ${ROUND[f]} ${old === 'No Assessment' ? '—' : old} → ${v}`, s.name, () => {
      r[f] = v;
      if (f === 'ml') { if (v === 'Dropped' && r.el === 'No Assessment') r.el = 'Dropped'; else if (v !== 'Dropped' && r.el === 'Dropped' && !r.left) r.el = 'No Assessment'; }
    });
    const p = f === 'bl' ? null : prog(r, f === 'ml' ? 'bl' : 'ml', f);
    if (p && p[1] !== 'Not Applicable') toast(`${r.first}: ${ROUND[f]} ${v} · ${p[0]} · ${p[1]}`, true);
    else toast(`${r.first}: ${ROUND[f]} ${v}.`, true);
  }
  // Click a cell and type: names and anecdotes are corrected in place.
  function editText(cell, i, f) {
    hideFloating();
    const s = sec(), r = s.rows[i], max = { anec: 120, sur: 80, first: 80, mi: 10 }[f];
    cell.innerHTML = `<input value="${esc(r[f])}" maxlength="${max}" aria-label="${{ anec: 'Anecdote', sur: 'Surname', first: 'First name', mi: 'Middle initial' }[f]}">`;
    const inp = cell.querySelector('input');
    inp.focus(); inp.select();
    let done = false;
    const finish = (keep) => {
      if (done) return;
      done = true;
      let v = inp.value.trim();
      if (f === 'mi') v = normMi(v);
      if (!keep || v === (r[f] || '')) { render(); return; }
      if ((f === 'sur' || f === 'first') && !v) { render(); toast('A name cannot be empty.'); return; }
      if (f === 'anec') { change(`${fullName(r)}: anecdote ${r.anec ? 'changed' : 'added'}`, s.name, () => { r.anec = v; }); return; }
      const before = fullName(r), after = fullName({ ...r, [f]: v });
      change(`Name changed: ${before} → ${after}`, s.name, () => { r[f] = v; });
      toast(`Name changed: ${after}`, true);
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', () => finish(true));
  }
  // The columns the selection moves over, left to right: the name cells (as the layout shows them), then the class
  // days (Attendance) or the three levels and the anecdote (Levels & anecdotes).
  const FIELDS = ['bl', 'ml', 'el', 'anec'];
  function selCols(s) {
    const names = ['sur', 'first', 'mi'].filter((f) => $(`#body td.ed[data-r="0"][data-f="${f}"]`)).map((f) => ({ f }));
    return [...names, ...(S.part === 'lev' ? FIELDS.map((f) => ({ f })) : s.dates.map((_, k) => ({ k })))];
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

  // ------------------------------------------------------------------ an achiever: add, details, Dropped, remove
  function achieverDialog(i) {
    const s = sec(), isNew = i == null, r = isNew ? { sur: '', first: '', mi: '' } : s.rows[i];
    const all = fullDates(s), firstDay = all[0] || TODAY;
    const joinedDefault = isNew ? (firstDay < TODAY ? TODAY : '') : r.joined || '';
    const wasOut = !isNew && !!leftOf(r);
    const empty = !isNew && noRecords(s, r);
    const d = openDialog(`<h2>${isNew ? 'Add an achiever' : 'Achiever details'}</h2>
      <div class="sub">${esc(s.name)} · No. ${isNew ? s.rows.length + 1 : i + 1}${isNew ? ' · class days before they join stay empty and are not counted' : ''}</div>
      <div class="row3"><label class="flabel">Surname<input class="field" id="aSur" value="${esc(r.sur)}" maxlength="80"></label>
        <label class="flabel">First Name<input class="field" id="aFirst" value="${esc(r.first)}" maxlength="80"></label>
        <label class="flabel">M.I.<input class="field" id="aMi" value="${esc(r.mi)}" maxlength="10"></label></div>
      <label class="flabel">In the class from<input class="field" type="date" id="aJoin" value="${joinedDefault}"><span class="hint">Leave it empty if they were there from the first class (${long(firstDay)}).</span></label>
      ${isNew ? '' : `<span class="flabel">Status</span>
        <div class="radios"><label><input type="radio" name="aSt" value="in" ${wasOut ? '' : 'checked'}> In the class</label>
          <label><input type="radio" name="aSt" value="out" ${wasOut ? 'checked' : ''}> Dropped · left the program on <input class="field inline" type="date" id="aLeft" value="${r.left || TODAY}"></label></div>
        <span class="hint">A Dropped achiever keeps every past mark, level and note. Class days after they leave are not counted.${empty ? '' : ' "Remove row" is only for a row added by mistake, before it has any records.'}</span>`}
      <div class="err" hidden></div>
      <div class="ft">${isNew ? '' : `<button class="btn ghost danger-t" data-x="remove" ${empty ? '' : 'disabled'}>Remove row</button>`}<span class="sp"></span>
        <button class="btn ghost" data-x="close">Cancel</button><button class="btn primary" data-x="save">${isNew ? 'Add achiever' : 'Save'}</button></div>`);
    d.addEventListener('click', async (e) => {
      const x = e.target.closest('[data-x]');
      if (!x || x.disabled) return;
      if (x.dataset.x === 'close') { hideFloating(); return; }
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
      const out = !isNew && d.querySelector('input[name="aSt"]:checked').value === 'out';
      const left = out ? $('#aLeft').value || '' : '';
      if (!sur || !first) return dlgErr(d, 'Type the surname and the first name.');
      if (out && !left) return dlgErr(d, 'Pick the day they left the program.');
      if (joined && left && left <= joined) return dlgErr(d, 'The day they left must come after the day they joined.');
      const newName = fullName({ sur, first, mi });
      if (isNew) {
        if (s.rows.length >= MAX_ROWS) return dlgErr(d, `AHA's sheet holds ${MAX_ROWS} achievers in a class.`);
        const row = { sur, first, mi, marks: '.'.repeat(s.dates.length), fut: '.'.repeat((s.futureDates || []).length), notes: {}, bl: 'No Assessment', ml: 'No Assessment', el: 'No Assessment', anec: '', ...(joined ? { joined } : {}) };
        change(`Added ${newName}`, s.name, () => { s.rows.push(row); }, { log: `Added ${newName} as No. ${s.rows.length + 1}${joined ? `, in the class from ${long(joined)}` : ''}` });
        toast(`${newName} added as No. ${s.rows.length}.`, true);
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
      if (out && (!wasOut || (r.left || '') !== left)) lines.push(`${newName} marked Dropped: left the program on ${long(left)}`);
      if (!out && wasOut) lines.push(`${newName} is back in the class`);
      if (!lines.length) { hideFloating(); return; }
      change(lines.length === 1 ? lines[0] : `${newName}: details changed`, s.name, () => {
        Object.assign(r, { sur, first, mi });
        if (joined) r.joined = joined; else delete r.joined;
        if (out) { r.left = left; if (r.ml === 'No Assessment') r.ml = 'Dropped'; if (r.el === 'No Assessment') r.el = 'Dropped'; }
        else { delete r.left; if (wasOut) { if (r.ml === 'Dropped') r.ml = 'No Assessment'; if (r.el === 'Dropped') r.el = 'No Assessment'; } }
      }, { log: () => lines.forEach((l) => log(l, s.name)) });
      toast(lines.join(' · '), true);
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
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (floating.length && !t.closest('.menu, .pop, .dialog')) {
      if (t.closest('.scrim')) { hideFloating(); return; }
      const keep = t.closest('td.mk, td.ed, [data-pea], th.d, td.no, [data-act], [data-tab], [data-part], [data-go]');
      hideFloating();
      if (!keep) return;
    }
    const tab = t.closest('[data-tab]');
    if (tab) { const k = tab.dataset.tab; if (S.secs[k]) openSection(k); else { S.tab = k; SEL = null; save(); render(false); $('#body').scrollTo(0, 0); } return; }
    const part = t.closest('[data-part]');
    if (part) { setPart(part.dataset.part === 'lev' ? 'lev' : 'att'); return; }
    const go = t.closest('[data-go]');
    if (go) { goTo(go.dataset.go); return; }
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act, s = isSection() ? sec() : null;
      if (a === 'list' || a === 'sheet') { S.view = a; save(); render(false); if (a === 'sheet') { if (S.part === 'lev') $('#body').scrollLeft = 0; else toToday(); } }
      else if (a === 'fill' && s && s.today >= 0) fillRest(s, s.today);
      else if (a === 'cancel') cdtDialog();
      else if (a === 'add' && s) achieverDialog(null);
      else if (a === 'class' && s) classDialog();
      else if (a === 'undo') undo();
      else if (a === 'redo') redo();
      else if (a === 'keys') showKeys();
      else if (a === 'toastx') { const el = $('.toast'); if (el) el.hidden = true; }
      return;
    }
    const cd = t.closest('[data-cdt]');
    if (cd) { cdtDialog({ index: +cd.dataset.cdt }); return; }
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
      if (f === 'bl' || f === 'ml' || f === 'el') levelMenu(cell, i, f); else editText(cell, i, f);
    }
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
  const ROUND_KEYS = ['bl', 'ml', 'el'];
  function shortcutGroups() {
    return [
      ['Marking', [['P · E · A', 'Present, Excused or Absent on the selected day (Enter or ↓ goes to the next achiever)'], ['N', 'The reason (note) for the selected E or A'], ['Delete', 'Clear the selected mark'], ['F', 'Fill the rest of the day with P: the selected day, or today'], ['M', 'Mark today: the first achiever not marked yet'], ['C', 'Cancel a class on the selected day (the CDT form)']]],
      ['Moving around', [['← ↑ → ↓', 'Move between cells (Enter goes down)'], ['Tab · Shift+Tab', 'Next or previous cell'], ['T', "Go to today's column"], ['L', 'Switch between Attendance and Levels & anecdotes'], ['[ · ]', 'Previous or next tab (Summary, CDT, the classes, Change history)']]],
      ['Levels and anecdotes', [[`1 – ${LEVELS.length}`, `On a level cell, pick the level: ${LEVELS.map((l, n) => `${n + 1} ${l}`).join(', ')}`], ['0', 'No Assessment'], ['D', 'Dropped (Midline and Endline)'], ['F2', 'Open the level list, or edit the name or anecdote']]],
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
    const order = ['sum', 'cdt', ...Object.keys(S.secs), 'hist'];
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
    SEL = { r: i, f: ROUND_KEYS.find((f) => !r[f] || r[f] === 'No Assessment') || 'bl' };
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
      const pick = /^[1-9]$/.test(key) && +key <= LEVELS.length ? LEVELS[+key - 1] : key === '0' ? 'No Assessment' : low === 'd' ? 'Dropped' : null;
      if (pick) {
        e.preventDefault(); hideFloating();
        if (pick === 'Dropped' && SEL.f === 'bl') { toast('Baseline cannot be Dropped. For an achiever who left, click their No. and choose Dropped.'); return; }
        setLevel(SEL.r, SEL.f, pick);
        moveSel(1, 0);
        return;
      }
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
    onKey({ key: String(d.key || ''), shiftKey: !!d.shiftKey, ctrlKey: !!d.ctrlKey, metaKey: !!d.metaKey, altKey: false, target: document.body, preventDefault() {} });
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
  if (DS === 'server') { // the portal's top bar has the tracker's buttons
    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.type !== 'action') return;
      const n = e.data.name;
      if (n === 'mark') markToday();
      else if (n === 'cancel') cdtDialog();
      else if (n === 'export') exportNotice();
      else if (n === 'undo') undo();
      else if (n === 'redo') redo();
      else if (n === 'close') hideFloating(); // the portal's dimmed top bar was clicked
    });
  }
  // "Go to…" above the sheet: a month, today, or the first class day not marked yet.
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
  let wasCompact = compact(), lastW = window.innerWidth;
  window.addEventListener('resize', () => {
    // The frame can start small (before the portal shows it): when the layout changes, open at today again.
    if (compact() !== wasCompact) { wasCompact = compact(); render(false); if (isSection()) toToday(); }
    else if (window.innerWidth !== lastW && !$('.dialog')) hideFloating(); // menus sit at a cell; centred pop-ups stay
    lastW = window.innerWidth;
    if (pendingToday && $('#body').clientWidth) { pendingToday = false; if (isSection()) toToday(); }
  });

  // who is signed in, and which data this is
  const initials = ME.replace(/^(Tr\.|Teacher)\s+/i, '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  $('#who').textContent = `${ME} · ${RAW.center}`;
  $('#avatar').textContent = initials || 'T';
  $('#dsTag').hidden = DS !== 'real';
  $('#footText').innerHTML = DS === 'real'
    ? `<b style="color:var(--bad)">Real learner records</b> from AHA's ${esc(RAW.center)} ${esc(RAW.program)} tracker (file of ${long(RAW.asOf)}). For AHA's QA on this computer only.<br><a href="?data=example">Show the made-up example instead</a>`
    : `Prototype with made-up data. Changes stay in this browser.${window.MOCK_REAL ? '<br><a href="./">Show the real AHA data</a>' : ''}`;

  if (isSection()) openSection(S.tab); else render(false);
  }
})();

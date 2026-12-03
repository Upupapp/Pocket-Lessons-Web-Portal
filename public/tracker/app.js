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
  const REASONS = ['Sick', 'Family matter', 'Weather or flood', 'Transportation', 'School activity', 'Not known yet', 'Others'];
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
  const cf = (v) => (v >= 75 ? 'cf-g' : v >= 50 ? 'cf-y' : v > 0 ? 'cf-r' : 'cf-0'); // AHA's colour rule for rates
  const normMi = (v) => (/^[A-Za-zÑñ]\.?$/.test(v) ? `${v.replace('.', '').toUpperCase()}.` : v);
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
  // The tracker as the server keeps it: every class's dates (with those still to come), the CDT list, the history.
  function toDoc() {
    const sections = {};
    for (const [k, s] of Object.entries(S.secs)) {
      sections[k] = {
        name: s.name, teacher: s.teacher, dates: fullDates(s), ...(s.days ? { days: s.days } : {}),
        rows: s.rows.map((r) => ({
          sur: r.sur, first: r.first, mi: r.mi, marks: fullMarks(s, r), notes: r.notes, bl: r.bl, ml: r.ml, el: r.el, anec: r.anec,
          ...(r.joined ? { joined: r.joined } : {}), ...(r.left ? { left: r.left } : {}),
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

  // ------------------------------------------------------------------ the sheet
  const W = { date: 26, dp: 50, pc: 66, bl: 116, ml: 116, el: 96, pn: 30, res: 92, anec: 230 };
  const leftCols = () => (compact() ? [26, 132, 8] : [30, 106, 118, 36, 12]);
  const lefts = () => { const w = leftCols(); return w.map((_, i) => w.slice(0, i).reduce((a, b) => a + b, 0)); };

  function renderSheet() {
    const s = sec(), c = compact(), L = lefts(), n = s.dates.length;
    const fz = (i, cls, inner, span = 1, tag = 'th', attrs = '') => `<${tag} class="fz ${cls}" style="left:${L[i]}px"${span > 1 ? ` colspan="${span}"` : ''}${attrs}>${inner}</${tag}>`;
    const strip = L.length - 1, st = s.dates.map((_, k) => colState(s, k));
    const h = {};
    h[1] = fz(0, 'dk', '', L.length) + `<th class="dk att" colspan="${n + 2}">ATTENDANCE</th>`;
    h[2] = fz(0, 'dk', '', L.length);
    h[3] = fz(0, 'dk sec', `${esc(s.name)}<small>${esc(schedText(s))}</small><em>Class details</em>`, L.length - 1, 'th', ' title="Class details: name, teacher, class days"') + fz(strip, 'dk', '');
    h[4] = c ? fz(0, 'dk lab', `Teacher · ${esc(s.teacher)}`, 2) + fz(strip, 'dk pl P', 'P')
      : fz(0, 'dk', '') + fz(1, 'dk lab', 'Teacher') + fz(2, 'dk tn', esc(s.teacher), 2) + fz(strip, 'dk pl P', 'P');
    h[5] = fz(0, 'dk lab', "Achiever's Name", L.length - 1) + fz(strip, 'dk pl E', 'E');
    h[6] = c ? fz(0, 'dk lab', 'No.') + fz(1, 'dk lab', 'Name') + fz(strip, 'dk pl A', 'A')
      : fz(0, 'dk lab', 'No.') + fz(1, 'dk lab', 'Surname') + fz(2, 'dk lab', 'First Name') + fz(3, 'dk lab', 'M.I.') + fz(strip, 'dk pl A', 'A');
    for (let k = 0; k < n; k++) {
      const t = st[k], show = t === 'held' || (t === 'today' && marked(s) > 0);
      const tip = t === 'today' ? `Today · ${long(s.dates[k])}` : t === 'cancelled' ? `No class · ${cancelledOn(s, k).reason || 'cancelled'} (CDT)` : t === 'blank' ? `${long(s.dates[k])} · not marked yet` : long(s.dates[k]);
      const cls = t === 'today' ? ' tdy' : t === 'blank' ? ' nr' : t === 'cancelled' ? ' cx' : '';
      h[2] += `<th class="sno${cls}" data-k="${k}" title="${esc(tip)} · click for this day's options">${k + 1}</th>`;
      h[3] += `<th class="sdt${cls}" data-k="${k}" title="${esc(tip)} · click for this day's options"><span class="rot">${t === 'cancelled' ? `No class · ${short(s.dates[k])}` : long(s.dates[k])}</span></th>`;
      for (const [row, m] of [[4, 'P'], [5, 'E'], [6, 'A']]) h[row] += `<th class="c${m}" data-k="${k}">${show ? colCount(s, k, m) : ''}</th>`;
    }
    const total = (m) => s.rows.reduce((a, r) => a + [...r.marks].filter((x) => x === m).length, 0);
    h[2] += '<th class="dk hdp" rowspan="2"><span class="rot">NO. OF DAYS PRESENT</span></th><th class="hpc" rowspan="5" id="pcHead"><span class="rot">EQUIVALENT PERCENTAGE</span></th>';
    h[4] += `<th class="cP">${total('P')}</th>`; h[5] += `<th class="cE">${total('E')}</th>`; h[6] += `<th class="cA">${total('A')}</th>`;
    const head = (cls, txt, sub = '', id = '') => `<th class="dk hl ${cls}" rowspan="5"${id ? ` id="${id}"` : ''}>${txt}${sub ? `<small>${sub}</small>` : ''}</th>`;
    const PAIR = [['BL - ML', 'cbl'], ['ML - EL', 'cml'], ['BL - EL', 'cel']];
    h[1] += '<th class="dk"></th>'.repeat(10);
    const all = fullDates(s), startMonth = all.length ? MON[ymd(all[0])[1] - 1] : 'July'; // the baseline is taken when the class starts
    h[2] += head('cbl', 'Baseline Learning Level', startMonth, 'blHead') + head('cml', 'Midline Learning Level', 'November') + head('cel', 'Endline Learning Level', 'usually in March')
      + PAIR.map(([p, cls]) => `<th class="dk hl hpn ${cls}" rowspan="5" style="padding:0"><span class="rot">${p} Progress / Regress Level</span></th>`).join('')
      + PAIR.map(([p, cls]) => head(`hres ${cls}`, `${p} Learning Progress`)).join('') + head('han', 'Anecdote');

    const body = s.rows.map((r, i) => {
      const sk = streak(s, r), lo = leftOf(r);
      const flag = dropped(r) ? '<span class="flag mute">Dropped</span>' : lo ? `<span class="flag mute">Leaves ${short(lo)}</span>`
        : r.joined && r.joined > TODAY ? `<span class="flag mute">From ${short(r.joined)}</span>` : sk >= 3 ? `<span class="flag">${sk} in a row</span>` : '';
      const edf = (f) => ` data-r="${i}" data-f="${f}" title="Click to correct"`;
      let tr = fz(0, 'no', i + 1, 1, 'td', ` data-row="${i}" title="Achiever details: name, joining, Dropped"`);
      tr += c ? fz(1, 'nm', `${esc(r.sur)}, ${esc(r.first)}${flag}`, 1, 'td', ` data-row="${i}"`) + fz(strip, 'dk', '', 1, 'td')
        : fz(1, 'nm ed', esc(r.sur), 1, 'td', edf('sur')) + fz(2, 'nm ed', esc(r.first) + flag, 1, 'td', edf('first')) + fz(3, 'nm c ed', esc(r.mi), 1, 'td', edf('mi')) + fz(strip, 'dk', '', 1, 'td');
      for (let k = 0; k < n; k++) {
        const m = r.marks[k], t = st[k], sel = SEL && SEL.r === i && SEL.k === k ? ' sel' : '';
        if (t === 'cancelled') { tr += `<td class="mk cx lock" data-r="${i}" data-k="${k}"></td>`; continue; }
        if (!inClass(r, s.dates[k])) { tr += `<td class="mk out lock${t === 'today' ? ' tdy' : ''}" data-r="${i}" data-k="${k}">${m === '.' ? '–' : m}</td>`; continue; }
        const cls = `mk${m !== '.' ? ` ${m}` : ''}${r.notes[k] ? ' nt' : ''}${m === '.' && t === 'held' ? ' gr' : ''}${t === 'today' ? ' tdy' : ''}${sel}`;
        tr += `<td class="${cls}" data-r="${i}" data-k="${k}">${m === '.' ? '' : m}</td>`;
      }
      const dn = den(s, r), v = dn ? (pres(r) / dn) * 100 : 0;
      tr += `<td class="dp">${pres(r)}</td><td class="pc ${dn ? cf(v) : 'cf-0'}">${dn ? `${v.toFixed(2)}%` : '—'}</td>`;
      const selF = (f) => (SEL && SEL.r === i && SEL.f === f ? ' sel' : '');
      for (const f of ['bl', 'ml', 'el']) tr += `<td class="lv ed${selF(f)}" data-r="${i}" data-f="${f}">${r[f] === 'No Assessment' ? '<span class="caret">▾</span>' : esc(r[f])}</td>`;
      const pr = [prog(r, 'bl', 'ml'), prog(r, 'ml', 'el'), prog(r, 'bl', 'el')];
      tr += pr.map((p) => (p ? `<td class="fx">${p[0]}</td>` : '<td class="gr"></td>')).join('');
      tr += pr.map((p) => (p ? `<td class="fx">${p[1]}</td>` : '<td class="gr"></td>')).join('');
      tr += `<td class="an ed${selF('anec')}" data-r="${i}" data-f="anec" title="${esc(r.anec)}">${esc(r.anec)}</td>`;
      return `<tr>${tr}</tr>`;
    }).join('');
    const addRow = s.rows.length < MAX_ROWS
      ? `<tr class="addrow">${fz(0, 'addc', `<button data-act="add">+ Add achiever</button>`, L.length, 'td')}<td colspan="${n + 12}"></td></tr>` : '';

    let b57 = fz(0, 'dk blab', 'Present', L.length), b58 = fz(0, 'dk blab', 'Rate · present ÷ enrolled', L.length);
    for (let k = 0; k < n; k++) {
      const p = colCount(s, k, 'P'), enrolled = s.rows.filter((r) => inClass(r, s.dates[k])).length;
      const done = st[k] === 'held' || (st[k] === 'today' && marked(s) === toMark(s) && toMark(s) > 0);
      b57 += `<th class="dk b57v">${st[k] === 'held' || (st[k] === 'today' && marked(s)) ? p : ''}</th>`;
      b58 += done && enrolled ? `<th class="b58v ${cf((p / enrolled) * 100)}">${Math.round((p / enrolled) * 100)}%</th>` : '<th class="dk"></th>';
    }
    const sumDen = s.rows.reduce((a, r) => a + den(s, r), 0), secRate = sumDen ? (total('P') / sumDen) * 100 : 0;
    b57 += '<th class="dk"></th><th class="dk"></th>' + '<th class="dk"></th>'.repeat(10);
    b58 += `<th class="dk"></th><th class="b58v ${cf(secRate)}" title="Class rate">${secRate.toFixed(2)}%</th>` + '<th class="dk"></th>'.repeat(10);

    const cols = leftCols().concat(Array(n).fill(W.date), [W.dp, W.pc, W.bl, W.ml, W.el, W.pn, W.pn, W.pn, W.res, W.res, W.res, W.anec]);
    return `<table class="xg" style="width:${cols.reduce((a, b) => a + b, 0)}px"><colgroup>${cols.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>
      <thead>${[1, 2, 3, 4, 5, 6].map((i) => `<tr class="h${i}">${h[i]}</tr>`).join('')}</thead><tbody>${body}${addRow}</tbody>
      <tfoot><tr class="b57">${b57}</tr><tr class="b58">${b58}</tr></tfoot></table>`;
  }

  // ------------------------------------------------------------------ phone list (today's class)
  function renderList() {
    const s = sec();
    const add = s.rows.length < MAX_ROWS ? '<button class="btn sm" data-act="add" style="justify-self:start">+ Add achiever</button>' : '';
    if (s.today < 0) return `<div class="empty">${esc(s.name)} has no class today (${esc(s.meta.label)}).<br><br><button class="btn" data-act="sheet">Open the sheet</button></div>`;
    if (cancelledOn(s, s.today)) return `<div class="empty">Today's class for ${esc(s.name)} is cancelled (CDT).<br><br><button class="btn" data-act="sheet">Open the sheet</button></div>`;
    const k = s.today, left = toMark(s) - marked(s);
    const rows = s.rows.map((r, i) => {
      const m = r.marks[k], out = !inClass(r, TODAY), note = r.notes[k], sk = streak(s, r);
      const sub = dropped(r) ? 'Dropped · not on today\'s list' : out ? `In the class from ${short(r.joined)}` : note ? note.split('\n')[0] : sk >= 3 ? `${sk} absences in a row` : '';
      return `<div class="lrow${out ? ' left' : ''}"><span class="no" data-row="${i}">${i + 1}</span><div class="who" data-row="${i}"><b>${esc(fullName(r))}</b>${sub ? `<small class="${m === 'A' || (!out && !note) ? 'bad' : ''}">${esc(sub)}</small>` : ''}</div>
        <div class="pea">${['P', 'E', 'A'].map((x) => `<button class="${x}${m === x ? ' on' : ''}${m === x && note ? ' nt' : ''}" data-pea="${x}" data-r="${i}" ${out ? 'disabled' : ''} aria-label="${x}">${x}</button>`).join('')}</div></div>`;
    }).join('');
    return `<div class="plist"><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:15px">Session ${k + 1} · Today, ${short(TODAY)}</b>
        <button class="btn sm" data-act="fill" style="margin-left:auto" ${left ? '' : 'disabled'}>Fill the rest with P</button></div>
      <div class="counts"><span class="cnt P">P ${colCount(s, k, 'P')}</span><span class="cnt E">E ${colCount(s, k, 'E')}</span><span class="cnt A">A ${colCount(s, k, 'A')}</span><span class="cnt N">${left} not yet</span></div>
      <div class="lbox"><div class="lhead"><span class="no">No.</span><span class="who">Achiever's Name</span><span class="pea"><i class="P">P</i><i class="E">E</i><i class="A">A</i></span></div>${rows}</div>${add}</div>`;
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
      return `<tr><td class="l">${esc(s.name)}</td><td class="l">${esc(s.teacher)}</td><td class="l">${esc(schedText(s))}</td><td>${n}</td><td>${held}${blank ? ` <small style="color:var(--warn)">(+${blank} not marked)</small>` : ''}</td>
        <td class="P">${P}</td><td class="E">${E}</td><td class="A">${A}</td><td class="${cf(rate)}" style="font-weight:800">${rate.toFixed(2)}%</td><td>${hi} of ${n}</td></tr>`;
    }).join('');
    const tRate = tDen ? (tP / tDen) * 100 : 0;
    const F3 = ['bl', 'ml', 'el'];
    const lvTot = { bl: Array(8).fill(0), ml: Array(8).fill(0), el: Array(8).fill(0) };
    const lv = keys.map((k) => F3.map((f, j) => {
      const s = S.secs[k], row = [...LEVELS.map((l) => s.rows.filter((r) => r[f] === l).length), s.rows.filter((r) => r[f] === 'No Assessment').length, s.rows.filter((r) => r[f] === 'Dropped').length];
      row.forEach((v, i) => { lvTot[f][i] += v; });
      return `<tr>${j === 0 ? `<td class="l" rowspan="3">${esc(s.name)}</td>` : ''}<td class="l">${ROUND[f]}</td>${row.map((v) => `<td>${v}</td>`).join('')}<td style="font-weight:800">${row.reduce((a, b) => a + b, 0)}</td></tr>`;
    }).join('')).join('');
    const pr = keys.map((k) => {
      const c = [0, 0, 0, 0];
      for (const r of S.secs[k].rows) { const p = prog(r, 'bl', 'ml'); if (!p || p[1] === 'Not Applicable') c[3]++; else c[p[1].startsWith('↑') ? 0 : p[1].startsWith('→') ? 1 : 2]++; }
      return c;
    });
    const prTot = [0, 1, 2, 3].map((i) => pr.reduce((a, c) => a + c[i], 0));
    return `<div class="page">
      <div><h3>Attendance</h3><div class="note">Rates are present ÷ enrolled achievers, over the class days that have marks. (AHA's sheet divides by 50 rows.)</div>
        <table class="st"><tr><th class="l">Class</th><th class="l">Teacher</th><th class="l">Schedule</th><th>Achievers</th><th>Sessions marked</th><th>P</th><th>E</th><th>A</th><th>Attendance rate</th><th>Achievers at 75% or more</th></tr>${att}
        <tr class="tot"><td class="l" colspan="3">${esc(RAW.center)} · ${esc(RAW.program)}</td><td>${tN}</td><td></td><td>${tP}</td><td>${tE}</td><td>${tA}</td><td class="${cf(tRate)}">${tRate.toFixed(2)}%</td><td>${tHi} of ${tN}</td></tr></table></div>
      <div><h3>Learning levels</h3><div class="note">Baseline, Midline and Endline (usually in March).</div>
        <table class="st"><tr><th class="l">Class</th><th class="l">Assessment</th>${LEVELS.map((l) => `<th>${l.replace(' w/ ', ' w/<br>')}</th>`).join('')}<th>No Assessment</th><th>Dropped</th><th>Total</th></tr>${lv}
        ${F3.map((f, j) => `<tr class="tot">${j === 0 ? '<td class="l" rowspan="3">TOTAL</td>' : ''}<td class="l">${ROUND[f]}</td>${lvTot[f].map((v) => `<td>${v}</td>`).join('')}<td>${lvTot[f].reduce((a, b) => a + b, 0)}</td></tr>`).join('')}</table></div>
      <div><h3>Progress status · baseline to midline</h3>
        <table class="st"><tr><th class="l">Class</th><th>↑ Increased</th><th>→ Retained</th><th>↓ Decreased</th><th>Not Applicable</th></tr>
        ${keys.map((k, i) => `<tr><td class="l">${esc(S.secs[k].name)}</td>${pr[i].map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}
        <tr class="tot"><td class="l">TOTAL</td>${prTot.map((v) => `<td>${v}</td>`).join('')}</tr></table></div></div>`;
  }

  // ------------------------------------------------------------------ CDT (Class Disruption Tracker)
  function renderCdt() {
    const rows = S.cdt.map((c, i) => [c, i]).sort((a, b) => a[0].date.localeCompare(b[0].date)).map(([c, i]) => `<tr class="cdtrow" data-cdt="${i}" title="Click to edit or delete"><td class="l">${esc(c.center)}</td><td class="l">${c.date ? long(c.date) : ''}</td><td class="l">${esc(c.teacher)}</td><td>${esc(c.section)}</td>
      <td class="l">${esc(c.sched)}</td><td class="l">${esc(c.reason)}</td><td class="l">${isIso(c.makeup) ? long(c.makeup) : esc(c.makeup)}</td><td>${esc(c.status)}</td><td><button class="btn sm" data-cdt="${i}">Edit</button></td></tr>`).join('');
    return `<div class="page"><div><h3>Class Disruption Tracker</h3><div class="note">A cancelled day shows as "No class" in the class's sheet and counts in no one's attendance. Click an entry to edit or delete it.</div>
      <table class="st"><tr><th class="l">Center</th><th class="l">Date</th><th class="l">Teacher</th><th>Section</th><th class="l">Schedule</th><th class="l">Reason</th><th class="l">Make-up Class</th><th>Status</th><th></th></tr>${rows}</table>
      <div style="margin-top:12px"><button class="btn" data-act="cancel">Cancel a class</button></div></div></div>`;
  }

  // ------------------------------------------------------------------ change history
  const whenText = (at) => { const d = new Date(at); return isNaN(d) ? '' : `${MON[d.getMonth()].slice(0, 3)} ${d.getDate()}, ${d.getFullYear()} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`; };
  function renderHistory() {
    const list = S.history.slice(0, 400);
    const rows = list.map((h) => `<tr><td class="l">${esc(whenText(h.at))}</td><td class="l">${esc(h.by)}</td><td class="l">${esc(h.cls || '')}</td><td class="l wrap">${esc(h.what)}</td></tr>`).join('');
    return `<div class="page"><div><h3>Change history</h3><div class="note">Every change made in Pocket Lessons: who made it, when, and what changed. Newest first.${S.history.length > 400 ? ' Showing the latest 400.' : ''}</div>
      ${list.length ? `<table class="st hist"><tr><th class="l">When</th><th class="l">Who</th><th class="l">Class</th><th class="l">What changed</th></tr>${rows}</table>`
        : '<p class="note" style="margin-top:12px">No changes yet. Marks, names, achievers, class details, levels, anecdotes and the CDT list are listed here as soon as they change.</p>'}</div></div>`;
  }

  // ------------------------------------------------------------------ page
  let SEL = null;
  function tellParent() {
    if (DS !== 'server') return;
    parent.postMessage({
      type: 'meta', markLabel: $('#markLbl').textContent, markDisabled: $('#markBtn').disabled,
      canUndo: UNDO.length > 0, canRedo: REDO.length > 0, undoLabel: UNDO.at(-1)?.what || '', redoLabel: REDO.at(-1)?.what || '',
    }, location.origin);
  }
  function render(keepScroll = true) {
    hideFloating();
    const body = $('#body'), sx = body.scrollLeft, sy = body.scrollTop;
    const s = isSection() ? sec() : null;
    $('#crumb').innerHTML = `Trackers › ${esc(RAW.program)} › <b>${s ? esc(s.name) : { sum: 'Attendance &amp; Assessment Sum', cdt: 'CDT', hist: 'Change history' }[S.tab] || ''}</b>`;
    const listMode = s && compact() && S.view === 'list';
    const todayOpen = s && s.today >= 0 && !cancelledOn(s, s.today);
    $('#markBtn').disabled = !todayOpen;
    $('#markLbl').textContent = todayOpen ? `Mark today · Session ${s.today + 1}` : s && s.today >= 0 ? 'Today: no class (CDT)' : s ? 'No class today' : 'Mark today';
    const undoBtns = EMBED ? '' : `<button class="btn sm" data-act="undo" ${UNDO.length ? '' : 'disabled'} title="Undo (Ctrl+Z)">↶ Undo</button><button class="btn sm" data-act="redo" ${REDO.length ? '' : 'disabled'} title="Redo (Ctrl+Y)">↷ Redo</button>`;
    let bar = '';
    if (s) {
      const months = [...new Set(s.dates.map((d) => ymd(d)[1]))];
      const blank = blankPast(s);
      const sw = `<div class="switch"><button class="${listMode ? 'on' : ''}" data-act="list">List</button><button class="${listMode ? '' : 'on'}" data-act="sheet">Sheet</button></div>`;
      const go = listMode ? '' : `<div class="go"><b>Go to</b>${months.map((m) => `<button data-go="m${m}">${MON[m - 1].slice(0, 3)}</button>`).join('')}${s.today >= 0 ? '<button class="today" data-go="today" title="Today (T)">Today</button>' : ''}<i></i><button data-go="levels" title="Levels &amp; anecdotes (L)">Levels &amp; anecdotes</button><i></i><button class="kb" data-act="keys" title="Keyboard shortcuts (?)">⌨ Shortcuts</button></div>`;
      const left = todayOpen ? toMark(s) - marked(s) : 0;
      const status = todayOpen ? `<span class="pill ${left ? 'warn' : 'good'}">Session ${s.today + 1} today · ${marked(s)} of ${toMark(s)} marked</span>${left && !listMode ? '<button class="btn sm" data-act="fill" title="Fill the rest with P (F)">Fill the rest with P</button>' : ''}`
        : `<span class="pill">${s.today >= 0 ? 'Today: no class (CDT)' : `No class today · ${esc(s.meta.label)}`}</span>`;
      const gap = blank.length && !listMode ? `<button class="pill warn" data-go="blank" title="Class days with a date but no marks yet">${blank.length} earlier session${blank.length > 1 ? 's' : ''} not marked yet</button>` : '';
      bar = `${sw}${go}<div class="tools">${undoBtns}<button class="btn sm" data-act="class">Class details</button>${status}${gap}${listMode ? '' : '<div class="key"><span><i class="sw"></i>White: you fill it in</span><span><i class="sw g"></i>Gray: fills itself in</span><span><i class="sw nt"></i>Has a note</span></div>'}</div>`;
    } else {
      const txt = { sum: `All classes of ${esc(RAW.program)} at ${esc(RAW.center)} · worked out from the class sheets`, cdt: "Every cancelled class and its make-up, with AHA's own lists", hist: 'Who changed what, and when' }[S.tab] || '';
      bar = `<span>${txt}</span>${undoBtns ? `<div class="tools">${undoBtns}</div>` : ''}`;
    }
    $('#bar').innerHTML = bar;
    body.innerHTML = s ? (listMode ? renderList() : renderSheet()) : S.tab === 'sum' ? renderSummary() : S.tab === 'hist' ? renderHistory() : renderCdt();
    const unused = RAW.unused || [];
    const tabs = [['sum', '👁️ Attendance & Assessment Sum'], ['cdt', DS === 'real' ? 'Copy of CDT' : 'CDT'], ...Object.keys(S.secs).map((k) => [k, S.secs[k].name]), ['hist', '🕘 Change history']];
    $('#tabs').innerHTML = tabs.map(([k, t]) => `<button class="${S.tab === k ? 'on' : ''}" data-tab="${esc(k)}">${esc(t)}</button>`).join('')
      + (unused.length ? `<span class="r">${esc(unused.length > 1 ? `${unused[0]} to ${unused[unused.length - 1]}` : unused[0])} ${unused.length > 1 ? 'are' : 'is'} not used</span>` : '');
    if (keepScroll) { body.scrollLeft = sx; body.scrollTop = sy; }
    tellParent();
  }
  function scrollToCol(target, alignRight) {
    const body = $('#body'), frozen = leftCols().reduce((a, b) => a + b, 0);
    if (target) body.scrollLeft = alignRight ? target.offsetLeft + target.offsetWidth - body.clientWidth + 4 : target.offsetLeft - frozen;
  }
  // Open a class at today's end of the sheet. Inside the portal the frame can still be hidden for a moment (no size
  // yet): then it scrolls as soon as it shows.
  let pendingToday = false;
  function toToday() {
    if (!$('#pcHead')) return;
    if (!$('#body').clientWidth) { pendingToday = true; return; }
    scrollToCol($('#pcHead'), true);
  }
  function openSection(k) {
    S.tab = k; SEL = null; save(); render(false);
    $('#body').scrollTop = 0;
    toToday();
  }

  // ------------------------------------------------------------------ floating pieces
  let floating = [];
  function hideFloating() { floating.forEach((el) => el.remove()); floating = []; hideNote(); }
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
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.innerHTML = `<span>${esc(msg)}</span>${withUndo && UNDO.length ? '<button data-act="undo">Undo</button>' : ''}`;
    t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, withUndo ? 6500 : 3800);
  }
  const cellOf = (i, k) => $(`#body td.mk[data-r="${i}"][data-k="${k}"]`);
  const noteTime = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  function openDialog(html, cls = '') {
    hideFloating();
    const sc = document.createElement('div'); sc.className = 'scrim';
    const d = document.createElement('div'); d.className = `dialog ${cls}`;
    d.innerHTML = html;
    document.body.append(sc, d); floating.push(sc, d);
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
    const s = sec(), cur = s.rows[i].marks[k];
    const m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = `<div class="t">${esc(s.rows[i].sur)}, ${esc(s.rows[i].first)} · ${short(s.dates[k])}</div>`
      + [['P', 'Present'], ['E', 'Excused'], ['A', 'Absent']].map(([x, t]) => `<button class="${cur === x ? 'on' : ''}" data-m="${x}"><b style="width:22px">${x}</b>${t}</button>`).join('')
      + (cur !== '.' ? '<div class="sep"></div><button class="mute" data-m=".">Clear</button>' : '');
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
    let reason = REASONS.includes(oldReason) ? oldReason : '';
    const after = streakIf(s, i, k, m);
    const p = document.createElement('div');
    p.className = 'pop';
    p.innerHTML = `<div class="hd"><span class="cell ${m}">${m}</span><div><b>Why is ${esc(r.first)} ${m === 'A' ? 'absent' : 'excused'}?</b><div class="s">${esc(fullName(r))} · No. ${i + 1} · Session ${k + 1}, ${short(s.dates[k])}</div></div></div>
      <div class="chips">${REASONS.map((x) => `<button class="${x === reason ? 'on' : ''}" data-reason="${x}">${x}</button>`).join('')}</div>
      <label class="flabel">Note<input class="field" id="rNote" value="${esc(old.length > 2 ? old.slice(1, -1).join(' ') : '')}" placeholder="Who told you, and anything to follow up"></label>
      ${m === 'A' && after >= 3 ? `<div class="warn">● ${after}${after === 3 ? 'rd' : 'th'} absence in a row: ${esc(r.first)} goes on the follow-up list</div>` : ''}
      <div class="err" id="rErr" hidden>Pick a reason first. The Guide asks for one on every E and A.</div>
      <div class="ft"><span>Saved as the cell note</span><button class="btn sm ghost" data-x="cancel">Cancel</button><button class="btn sm primary" data-x="save">Save ↵</button></div>`;
    document.body.appendChild(p); floating.push(p);
    const cell = cellOf(i, k) || $(`#body [data-pea][data-r="${i}"]`);
    if (cell && !compact()) place(p, cell, 'left');
    p.addEventListener('click', (e) => {
      const c = e.target.closest('[data-reason]');
      if (c) { reason = c.dataset.reason; p.querySelectorAll('[data-reason]').forEach((b) => b.classList.toggle('on', b === c)); $('#rErr').hidden = true; return; }
      const x = e.target.closest('[data-x]');
      if (x?.dataset.x === 'cancel') { hideFloating(); return; }
      if (x?.dataset.x === 'save') saveReason();
    });
    p.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveReason(); } if (e.key === 'Escape') hideFloating(); });
    setTimeout(() => $('#rNote')?.focus(), 0);
    function saveReason() {
      if (!reason) { $('#rErr').hidden = false; return; }
      const note = $('#rNote').value.trim(), was = r.marks[k];
      const text = [`${m === 'A' ? 'Absent' : 'Excused'} · ${reason}`, ...(note ? [note.endsWith('.') ? note : `${note}.`] : []), `Marked by ${ME} (Pocket Lessons), ${short(s.dates[k])}, ${noteTime()}.`].join('\n');
      change(`${fullName(r)} · ${short(s.dates[k])} · ${m} (${reason})`, s.name, () => { setMark(s, i, k, m); r.notes[k] = text; },
        { log: () => (was === m ? log(`${fullName(r)}: reason for ${short(s.dates[k])} changed (${reason})`, s.name) : logMark(s, r, k, was, m, reason)) });
      moveSel(1, 0);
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
    m.innerHTML = `<div class="t">${ROUND[f]} · ${esc(r.sur)}, ${esc(r.first)}</div>`
      + LEVELS.map((l) => `<button class="${r[f] === l ? 'on' : ''}" data-l="${l}">${l}${f !== 'bl' && r.bl === l ? '<small>Baseline</small>' : ''}</button>`).join('')
      + `<div class="sep"></div>${f !== 'bl' ? `<button class="mute${r[f] === 'Dropped' ? ' on' : ''}" data-l="Dropped">Dropped</button>` : ''}<button class="mute${r[f] === 'No Assessment' ? ' on' : ''}" data-l="No Assessment">No Assessment</button>`;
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
  // The columns the selection moves over, left to right: the name cells (as the layout shows them), the class days,
  // then the three levels and the anecdote.
  const FIELDS = ['bl', 'ml', 'el', 'anec'];
  function selCols(s) {
    const names = ['sur', 'first', 'mi'].filter((f) => $(`#body td.ed[data-r="0"][data-f="${f}"]`)).map((f) => ({ f }));
    return [...names, ...s.dates.map((_, k) => ({ k })), ...FIELDS.map((f) => ({ f }))];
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
    m.innerHTML = `<div class="t">Session ${k + 1} · ${dayName(d)}, ${short(d)}</div>`
      + (unmarked ? `<button data-c="fill">Fill the rest with P<small>${unmarked}</small></button>` : '')
      + (c ? '<button data-c="cdt">Edit its CDT entry…</button>' : !marksIn ? '<button data-c="cancel">No class this day (CDT)…</button>' : '')
      + `<div class="sep"></div>${marksIn ? '<button class="mute" disabled>Has marks: stays a class day</button>' : '<button class="mute" data-c="remove">Remove this class day</button>'}`;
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
        <label class="flabel">Status<select class="field" id="cStatus"><option value="" ${!status ? 'selected' : ''}>—</option>${CDT_STATUS.map((x) => `<option ${x === status ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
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
      const keep = t.closest('td.mk, td.ed, [data-pea], th.sno, th.sdt, td.no, [data-act]');
      hideFloating();
      if (!keep) return;
    }
    const tab = t.closest('[data-tab]');
    if (tab) { const k = tab.dataset.tab; if (S.secs[k]) openSection(k); else { S.tab = k; SEL = null; save(); render(false); $('#body').scrollTo(0, 0); } return; }
    const go = t.closest('[data-go]');
    if (go) {
      const s = sec(), v = go.dataset.go;
      if (v === 'levels') scrollToCol($('#blHead'));
      else if (v === 'today') scrollToCol($('#pcHead'), true);
      else if (v === 'blank') scrollToCol($(`#body th.sno[data-k="${blankPast(s)[0]}"]`));
      else { const m = +v.slice(1), k = s.dates.findIndex((d) => ymd(d)[1] === m); scrollToCol($(`#body th.sno[data-k="${k}"]`)); }
      return;
    }
    const act = t.closest('[data-act]');
    if (act) {
      const a = act.dataset.act, s = isSection() ? sec() : null;
      if (a === 'list' || a === 'sheet') { S.view = a; save(); render(false); if (a === 'sheet' && $('#pcHead')) scrollToCol($('#pcHead'), true); }
      else if (a === 'fill' && s && s.today >= 0) fillRest(s, s.today);
      else if (a === 'cancel') cdtDialog();
      else if (a === 'add' && s) achieverDialog(null);
      else if (a === 'class' && s) classDialog();
      else if (a === 'undo') undo();
      else if (a === 'redo') redo();
      else if (a === 'keys') showKeys();
      return;
    }
    const cd = t.closest('[data-cdt]');
    if (cd) { cdtDialog({ index: +cd.dataset.cdt }); return; }
    if (t.closest('th.sec')) { classDialog(); return; }
    const col = t.closest('th.sno, th.sdt');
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
      ['Moving around', [['← ↑ → ↓', 'Move between cells (Enter goes down)'], ['Tab · Shift+Tab', 'Next or previous cell'], ['T', "Go to today's column"], ['L', 'Go to Levels & anecdotes'], ['[ · ]', 'Previous or next tab at the bottom']]],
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
    SEL = { r: SEL ? SEL.r : 0, k: s.today };
    render();
    scrollToCol($('#pcHead'), true);
  }
  function goLevels() {
    const s = sec(), i = SEL ? SEL.r : 0, r = s.rows[i];
    if (!r) return;
    // The first round not assessed yet for this achiever (Baseline when all are done).
    SEL = { r: i, f: ROUND_KEYS.find((f) => !r[f] || r[f] === 'No Assessment') || 'bl' };
    render();
    scrollToCol($('#blHead'));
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
    SEL = { r: Math.max(0, i), k: s.today }; render();
    scrollToCol($('#pcHead'), true);
    cellOf(SEL.r, SEL.k)?.scrollIntoView({ block: 'nearest' });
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
    });
  }
  $('#exportBtn').addEventListener('click', (e) => {
    if (DS !== 'example') { e.preventDefault(); exportNotice(); return; }
    toast('Downloading the example export (AHA layout). It holds the example data, not changes made in this demo.');
  });
  $('#reset').addEventListener('click', () => { if (confirm('Put back the data from the file? Changes made in this browser will be lost.')) { localStorage.removeItem(KEY); S = fresh(); SEL = null; UNDO.length = 0; REDO.length = 0; openSection(Object.keys(S.secs)[0]); } });
  let wasCompact = compact();
  window.addEventListener('resize', () => {
    // The frame can start small (before the portal shows it): when the layout changes, open at today again.
    if (compact() !== wasCompact) { wasCompact = compact(); render(false); if (isSection()) toToday(); } else hideFloating();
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

// Responsive audit: every portal screen (Lessons section first) at Android phone, tablet, laptop and wide widths.
// Run before every release:   npm run audit:responsive      (builds first; or: node scripts/responsive-audit.mjs)
//
// It serves the browser-only build (dist/pocket-lessons-portal/browser) on a local port, signs in with the sample
// accounts and adds made-up lessons only (nothing real, nothing sent anywhere), then checks each screen:
//   fails  · the page scrolls sideways · something past the screen's edge · text cut off or spilling out
//          · controls or words on top of each other · content hidden sideways in a box with no sign of it
//          · on touch screens: a touch area under 24 px · on phones: text a person must read under 12 px (not the
//            editor's ribbon, small on phones on purpose)
//   notes  · on touch screens: a touch area under 44 px (the goal; a few small ones are fine where spaced out)
// Results, a summary and a screenshot of every screen go to dist/responsive-audit/ (never committed).
// Docs: 11-28-2026 Responsiveness Audit and Fix Plan (rules 1-11).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist/pocket-lessons-portal/browser');
const OUT = join(ROOT, 'dist/responsive-audit');
const PORT = Number(process.env.AUDIT_PORT || 4300);
const BASE = `http://localhost:${PORT}`;
// [width, height, touch screen]
const WIDTHS = [
  [320, 640, true], [360, 760, true], [412, 915, true], [768, 1024, true],
  [1024, 768, false], [1280, 800, false], [1440, 900, false], [1920, 1080, false],
];
mkdirSync(join(OUT, 'shots'), { recursive: true });

// ---------- A small static server for the build (any unknown path gets the app, as on the real host) ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    const body = await readFile(join(DIST, path === '/' ? '/index.html' : path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(200, { 'content-type': 'text/html' }).end(await readFile(join(DIST, 'index.html')));
  }
});
await new Promise((ok) => server.listen(PORT, ok));

/** The checks, run inside the page: only what a person can see (pages under an open pop-up don't count). */
function audit(touch) {
  const vw = innerWidth;
  const out = [];
  const add = (type, detail) => out.push({ type, ...detail });
  const describe = (el) => {
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter((c) => !c.startsWith('ng-')).slice(0, 3).join('.') : '';
    const comp = (() => { for (let p = el; p; p = p.parentElement) if (p.tagName.includes('-')) return p.tagName.toLowerCase(); return ''; })();
    const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `${comp ? comp + ' › ' : ''}${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${text ? ` "${text}"` : ''}`;
  };
  const shown = (el) => {
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05;
  };
  // The part of an element that can be seen: its box cut by every ancestor that clips, and by the screen's sides.
  const seen = (el) => {
    const r = el.getBoundingClientRect();
    let box = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      if (!shown(p)) return null;
      const cs = getComputedStyle(p);
      if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        const q = p.getBoundingClientRect();
        box = { l: Math.max(box.l, q.left), t: Math.max(box.t, q.top), r: Math.min(box.r, q.right), b: Math.min(box.b, q.bottom) };
      }
      if (box.r - box.l < 2 || box.b - box.t < 2) return null;
    }
    return box.r - box.l >= 2 && box.b - box.t >= 2 ? box : null;
  };
  // Drawings of a phone or a laptop (the welcome pages, the child's phone in a preview): decoration, not reading.
  const decorative = (el) => !!el.closest('pl-welcome-devices, .phone .status, pl-splash');
  const doc = document.documentElement;
  const modals = [...document.querySelectorAll('dialog')].filter((d) => d.open && d.matches(':modal'));
  const popovers = [...document.querySelectorAll('[popover]')].filter((p) => p.matches(':popover-open') && p.getBoundingClientRect().height > 40);
  const root = popovers.length ? popovers[popovers.length - 1] : modals.length ? modals[modals.length - 1] : document.body;

  if (doc.scrollWidth > vw + 1) add('page-scrolls-sideways', { detail: `page is ${doc.scrollWidth}px wide on a ${vw}px screen` });

  const all = [...root.querySelectorAll('*')].filter((el) => !(el instanceof SVGElement) && !['SCRIPT', 'STYLE'].includes(el.tagName) && shown(el));
  const vis = all.map((el) => [el, seen(el)]).filter(([, b]) => b);
  for (const [el, b] of vis) {
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 1 && r.left < vw - 1 && b.r > vw + 1) || (r.left < -1 && r.right > 1 && b.l < -1)) add('past-screen-edge', { el: describe(el), detail: `${Math.round(r.left)}–${Math.round(r.right)} of ${vw}` });
  }
  const hasText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  // An invisible touch area (an absolute ::after around a small control) is not text spilling out.
  const touchArea = (el) => { const pc = getComputedStyle(el, '::after'); return pc.content !== 'none' && pc.position === 'absolute'; };
  for (const [el] of vis) {
    if (!hasText(el) || touchArea(el)) continue;
    const cs = getComputedStyle(el);
    const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
    if (/(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis' && !clamp) add('text-cut-off', { el: describe(el), detail: `${el.scrollWidth}px of text in ${el.clientWidth}px` });
    if (cs.overflowX === 'visible' && cs.whiteSpace !== 'nowrap' && el.scrollWidth > el.clientWidth + 4 && el.clientWidth > 0 && cs.display !== 'inline') add('text-spills-out', { el: describe(el), detail: `${el.scrollWidth}px in ${el.clientWidth}px` });
  }
  // Content hidden sideways inside a box (a table wider than its card), unless the box shows a fade and arrows, or its
  // own scroll bar (the school registers).
  // Only what could be seen counts: a closed panel waiting off to the side (hidden) is not content.
  const spillsVisibly = (box) => {
    const br = box.getBoundingClientRect();
    for (const d of box.querySelectorAll('*')) {
      if ((d instanceof SVGElement && !(d instanceof SVGSVGElement)) || d.closest('[aria-hidden="true"]')) continue;
      const cs = getComputedStyle(d);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const r = d.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.right > br.right + 8 || r.left < br.left - 8)) return true;
    }
    return false;
  };
  for (const [el] of vis) {
    const cs = getComputedStyle(el);
    if (!/(auto|scroll|hidden|clip)/.test(cs.overflowX) || cs.textOverflow === 'ellipsis' || (cs.webkitLineClamp && cs.webkitLineClamp !== 'none')) continue;
    if (el.clientWidth < 40 || el.hasAttribute('plscrolledges') || el === doc || el === document.body || el.matches('input, textarea, select')) continue;
    if (parseFloat(getComputedStyle(el, '::-webkit-scrollbar').height) >= 8) continue;
    const extra = el.scrollWidth - el.clientWidth;
    if (extra > 8 && spillsVisibly(el)) add('hidden-sideways', { el: describe(el), detail: `${extra}px hidden (${el.scrollWidth} in ${el.clientWidth})` });
  }
  // A bar that stays put (sticky or fixed) covers what scrolls under it: that is not an overlap.
  const pinned = (el) => { for (let p = el; p && p !== root && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p).position; if (s === 'sticky' || s === 'fixed') return true; } return false; };
  // The fixed columns of a register (No., the name, the actions): the other columns pass under them.
  const fixedColumn = (el) => { const c = el.closest('th, td'); const s = c && getComputedStyle(c); return !!s && s.position === 'sticky' && (s.left !== 'auto' || s.right !== 'auto'); };
  const underColumn = (a, b) => !!a.closest('table') && a.closest('table') === b.closest('table') && fixedColumn(a) !== fixedColumn(b);
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab]';
  const ctrls = vis.filter(([el]) => el.matches(sel) && !el.disabled);
  for (let i = 0; i < ctrls.length; i++) {
    for (let j = i + 1; j < ctrls.length; j++) {
      const [a, ra] = ctrls[i];
      const [b, rb] = ctrls[j];
      if (a.contains(b) || b.contains(a)) continue;
      // A button placed inside its own field on purpose (the password's Show).
      if (a.closest('.pw, .field-with-button') && a.closest('.pw, .field-with-button') === b.closest('.pw, .field-with-button')) continue;
      if (pinned(a) !== pinned(b) || underColumn(a, b)) continue;
      const w = Math.min(ra.r, rb.r) - Math.max(ra.l, rb.l);
      const h = Math.min(ra.b, rb.b) - Math.max(ra.t, rb.t);
      if (w > 3 && h > 3) add('controls-overlap', { el: `${describe(a)}  ×  ${describe(b)}`, detail: `${Math.round(w)}×${Math.round(h)}px` });
    }
  }
  const texts = vis.filter(([el]) => hasText(el) && el.childElementCount === 0);
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const [a, ra] = texts[i];
      const [b, rb] = texts[j];
      if (a.contains(b) || b.contains(a) || pinned(a) !== pinned(b) || underColumn(a, b)) continue;
      const w = Math.min(ra.r, rb.r) - Math.max(ra.l, rb.l);
      const h = Math.min(ra.b, rb.b) - Math.max(ra.t, rb.t);
      if (w > 6 && h > 6) add('words-overlap', { el: `${describe(a)}  ×  ${describe(b)}`, detail: `${Math.round(w)}×${Math.round(h)}px` });
    }
  }
  if (touch) {
    // The area a finger can use: the control, any invisible touch area around it (::after), and its label.
    const area = (el) => {
      const r = el.getBoundingClientRect();
      let a = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      const pc = getComputedStyle(el, '::after');
      if (pc.content !== 'none' && pc.position === 'absolute') {
        const n = (v) => (v.endsWith('px') ? parseFloat(v) : 0);
        a = { l: Math.min(a.l, r.left + n(pc.left)), t: Math.min(a.t, r.top + n(pc.top)), r: Math.max(a.r, r.right - n(pc.right)), b: Math.max(a.b, r.bottom - n(pc.bottom)) };
      }
      const label = el.matches('input, select, textarea') ? el.closest('label') : null;
      if (label) {
        const q = label.getBoundingClientRect();
        a = { l: Math.min(a.l, q.left), t: Math.min(a.t, q.top), r: Math.max(a.r, q.right), b: Math.max(a.b, q.bottom) };
      }
      return a;
    };
    for (const [el, b] of ctrls) {
      // The unit path's circles are cards; the child's phone is a drawing; a card's title link covers its whole card.
      if (el.closest('.trail, .phone, pl-child-set, pl-child-page') || el.matches('.stretch')) continue;
      const r = el.getBoundingClientRect();
      // Only part of it is in view (scrolled half out of a list): measured when it is in view.
      if ((b.r - b.l) * (b.b - b.t) < 0.6 * r.width * r.height) continue;
      const a = area(el);
      const w = Math.round(a.r - a.l), h = Math.round(a.b - a.t);
      if (w < 24 || h < 24) add('small-tap-target', { el: describe(el), detail: `${w}×${h}px` });
      else if (w < 44 || h < 44) add('tap-under-44', { el: describe(el), detail: `${w}×${h}px` });
    }
  }
  if (vw < 600) {
    for (const [el] of texts) {
      // The editor's ribbon is small on phones on purpose (the teacher's call, 28 Nov 2026: two fingers zoom in any
      // time); its touch areas still keep 24 px.
      if (decorative(el) || el.closest('pl-ribbon')) continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 12) add('tiny-text', { el: describe(el), detail: `${fs}px` });
    }
  }
  return out;
}

const FAIL = ['page-scrolls-sideways', 'past-screen-edge', 'text-cut-off', 'text-spills-out', 'controls-overlap', 'words-overlap', 'hidden-sideways', 'small-tap-target', 'tiny-text', 'audit-failed'];
const results = [];
// A full-page screenshot switches the browser's touch-screen emulation off (Playwright 1.49): switched on again after.
const sessions = new WeakMap();
async function touchOn(page) {
  let cdp = sessions.get(page);
  if (!cdp) sessions.set(page, (cdp = await page.context().newCDPSession(page)));
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
}
async function record(page, name, w, h, touch) {
  await page.waitForTimeout(450);
  const issues = await page.evaluate(audit, touch).catch((e) => [{ type: 'audit-failed', detail: String(e).slice(0, 160) }]);
  if (touch && !(await page.evaluate(() => matchMedia('(pointer: coarse)').matches))) issues.push({ type: 'audit-failed', detail: 'touch-screen emulation was off' });
  const file = `shots/${name}@${w}.jpg`;
  // Phones and tablets: the first screen, as the device shows it (a full-page capture is drawn without the
  // touch-screen styles). Laptops and wider: the whole page.
  await page.screenshot({ path: join(OUT, file), fullPage: !touch, type: 'jpeg', quality: 60 }).catch(() => page.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 60 }));
  if (touch) await touchOn(page);
  results.push({ name, width: w, height: h, touch, url: new URL(page.url()).pathname, file, issues });
  const fails = issues.filter((i) => FAIL.includes(i.type)).length;
  process.stdout.write(`${name}@${w}: ${fails ? fails + ' to fix' : 'ok'}  `);
}
async function skipIntro(page) {
  if (await page.locator('pl-splash').count()) {
    await page.keyboard.press('Escape');
    await page.locator('pl-splash').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  }
}
async function signIn(page, who) {
  await page.goto(BASE + '/sign-in');
  await page.waitForTimeout(700);
  await skipIntro(page);
  await page.getByRole('button', { name: who }).click();
  await page.waitForURL(/\/(app|admin)/, { timeout: 30000 });
  await page.waitForTimeout(600);
  await page.locator('pl-processing button[aria-label]').first().click({ timeout: 800 }).catch(() => {});
}
// Made-up lessons only: a math lesson with activities, a published one with a long title, one without a subject,
// two in the Trash, and a story unit.
const seedLessons = () => {
  const now = Date.now();
  const iso = (d) => new Date(now - d * 86400000).toISOString();
  const reading = (id, n, rec) => Array.from({ length: n }, (_, i) => ({ id: `${id}_p${i}`, text: 'Si Ana ay may maliit na tindahan sa palengke.', ...(i < rec ? { audioId: `aud_${id}_${i}`, audioBytes: 30000, audioSeconds: 6 } : {}) }));
  const act = (id) => ({ id, text: '3', blocks: [{ type: 'set', title: 'Count and Tap', instruction: 'Bilangin', answer: 'choice', kind: 'count', items: [{ n: 1, prompt: '3', answer: '3', choices: ['2', '3', '4'], icon: 'mango', count: 3 }] }] });
  const base = (id, subject, title, extra = {}) => ({
    id, title, level: 'Word', language: 'Tag-lish', objective: 'Reads short words about the market and counts to ten.', minutes: 8,
    pages: reading(id, 3, 1), activities: [], status: 'draft', version: 1, assignedLevels: ['Word'], classIds: ['cls_prev_a'],
    createdAt: iso(5), updatedAt: iso(1), ...(subject ? { subject } : {}), ...extra,
  });
  const lessons = [
    base('lsn_a_math', 'math', 'Mga Bilang sa Palengke', { numeracyLevel: '1-Digit Recognition', pages: [...reading('lsn_a_math', 2, 0), act('m1'), act('m2')] }),
    base('lsn_a_eng', 'english', 'The Little Red Hen and the Very Long Lesson Title That Wraps', { language: 'English', status: 'published', version: 2, publishedAt: iso(2), skippedChecks: ['voice'] }),
    base('lsn_a_fil', 'pagbasa', 'Ang Mabait na Aso', { language: 'Tagalog', status: 'published', version: 1, publishedAt: iso(3) }),
    base('lsn_a_sci', 'science', 'Paghuhugas ng Kamay', { activities: [{ id: 'a1', prompt: 'Alin?', choices: ['sabon', 'bato'], answer: 0 }] }),
    base('lsn_a_none', undefined, 'Wala pang Paksa', {}),
    base('lsn_a_t1', 'arts', 'Kulay ng Bahaghari', { trashedAt: iso(3) }),
    base('lsn_a_t2', 'gmrc', 'Pagtulong sa Kapwa', { trashedAt: iso(26) }),
  ];
  const unit = { id: 'unt_a_1', title: 'Si Mimi ang Pusa', level: 'Word', language: 'Tagalog', subject: 'english', sourceLabel: 'Reading for Grades 1-2', createdAt: iso(6) };
  const ul = [0, 1, 2].map((i) => base(`lsn_a_u${i}`, 'english', `Si Mimi · Part ${i + 1}`, { unitId: 'unt_a_1', unitIndex: i, kind: 'lesson' }));
  ul.push(base('lsn_a_ucp', 'english', 'Checkpoint', { unitId: 'unt_a_1', unitIndex: 3, kind: 'checkpoint' }));
  const old = JSON.parse(localStorage.getItem('pl.v1.lessons') || '[]');
  localStorage.setItem('pl.v1.lessons', JSON.stringify([...old.filter((l) => !String(l.id).startsWith('lsn_a_')), ...lessons, ...ul]));
  localStorage.setItem('pl.v1.units', JSON.stringify([unit]));
};

const browser = await chromium.launch();
for (const [w, h, touch] of WIDTHS) {
  const opts = { viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 };
  // ---------------- Teacher: the Lessons section first, then the other teacher pages ----------------
  const tctx = await browser.newContext(opts);
  const page = await tctx.newPage();
  try {
    await signIn(page, 'Sample teacher');
    await page.evaluate(seedLessons);
    const go = async (path) => { await page.goto(BASE + path); await page.waitForTimeout(900); };
    await go('/app/lessons');
    await record(page, '01-lessons', w, h, touch);
    await page.locator('.trash-btn').click().catch(() => {});
    await page.waitForTimeout(400);
    await record(page, '02-lessons-trash-panel', w, h, touch);
    await go('/app/lessons/import');
    await record(page, '03-lessons-import', w, h, touch);
    await go('/edit/new');
    await record(page, '04-new-lesson-subject', w, h, touch);
    await page.locator('.subj-tile', { hasText: 'Math' }).click().catch(() => {});
    await page.waitForTimeout(300);
    await record(page, '05-new-lesson-template', w, h, touch);
    await page.locator('.tpl', { hasText: 'AHA lesson routine' }).click().catch(() => {});
    await page.waitForURL(/\/edit\/lsn_/, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(900);
    await record(page, '06-editor', w, h, touch);
    await page.locator('pl-ribbon .missing').click().catch(() => {});
    await page.waitForTimeout(400);
    await record(page, '07-editor-whats-missing', w, h, touch);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    // On a phone, Play from start is under the top bar's More.
    if (await page.locator('pl-top-more .more').isVisible().catch(() => false)) {
      await page.locator('pl-top-more .more').click();
      await page.waitForTimeout(300);
      await record(page, '08a-editor-more-sheet', w, h, touch);
      await page.locator('pl-top-more .row', { hasText: 'Play from start' }).click().catch(() => {});
    } else {
      await page.getByRole('button', { name: 'Play from start' }).first().click().catch(() => {});
    }
    await page.waitForTimeout(700);
    await record(page, '08-editor-play-from-start', w, h, touch);
    await page.keyboard.press('Escape');
    await go('/edit/lsn_a_math');
    await record(page, '09-editor-math-activity', w, h, touch);
    await go('/app');
    await record(page, '10-dashboard', w, h, touch);
    await go('/app/learners');
    await record(page, '11-learners', w, h, touch);
    const lid = await page.evaluate(() => JSON.parse(localStorage.getItem('pl.v1.learners') || '[]')[0]?.id);
    if (lid) { await go('/app/learners/' + lid); await record(page, '12-learner-detail', w, h, touch); }
    await go('/assessment');
    await record(page, '13-assessments', w, h, touch);
  } catch (e) {
    console.log('\nteacher screens stopped at', w, String(e).slice(0, 200));
  }
  await tctx.close();

  // ---------------- Administrator ----------------
  const actx = await browser.newContext(opts);
  const ap = await actx.newPage();
  try {
    await signIn(ap, 'Sample administrator');
    for (const [n, path] of [
      ['20-admin-overview', '/admin'], ['21-admin-centers', '/admin/centers'], ['22-admin-staff', '/admin/staff'], ['23-admin-classes', '/admin/classes'],
      ['24-admin-families', '/admin/families'], ['25-admin-students', '/admin/students'], ['27-admin-audit', '/admin/audit'],
    ]) {
      await ap.goto(BASE + path);
      await ap.waitForTimeout(900);
      await record(ap, n, w, h, touch);
      // Teachers and staff, Classes, Families, Students: the list of the first center too.
      const open = ap.locator('pl-people .center:first-child .btn');
      if (!(await open.count())) continue;
      await open.click();
      await ap.waitForTimeout(500);
      await record(ap, n + '-list', w, h, touch);
    }
    await ap.goto(BASE + '/admin/families?add=1');
    await ap.waitForTimeout(1200);
    await record(ap, '28-admin-add-family', w, h, touch);
  } catch (e) {
    console.log('\nadministrator screens stopped at', w, String(e).slice(0, 200));
  }
  await actx.close();

  // ---------------- Public pages ----------------
  const pctx = await browser.newContext(opts);
  const pp = await pctx.newPage();
  try {
    await pp.goto(BASE + '/sign-in');
    await pp.waitForTimeout(700);
    await skipIntro(pp);
    await pp.waitForTimeout(1200);
    await record(pp, '30-sign-in', w, h, touch);
    for (const s of ['1', '2', '3']) {
      await pp.goto(BASE + '/welcome/' + s);
      await pp.waitForTimeout(700);
      await skipIntro(pp);
      await pp.waitForTimeout(1200);
      await record(pp, `3${s}-welcome-${s}`, w, h, touch);
    }
    await pp.goto(BASE + '/setup/not-a-real-link');
    await pp.waitForTimeout(1200);
    await record(pp, '35-setup-link', w, h, touch);
  } catch (e) {
    console.log('\npublic screens stopped at', w, String(e).slice(0, 200));
  }
  await pctx.close();
  console.log(`\n— ${w} px done`);
}
await browser.close();
server.close();

// ---------- Summary ----------
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
const lines = [];
const failing = results.filter((r) => r.issues.some((i) => FAIL.includes(i.type)));
lines.push(`Responsive audit · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · ${results.length} screen checks · ${failing.length} to fix`);
const groups = new Map();
for (const r of results) {
  for (const i of r.issues) {
    const key = `${i.type} | ${i.el ?? ''}`;
    if (!groups.has(key)) groups.set(key, { type: i.type, el: i.el ?? '', detail: i.detail, where: [] });
    groups.get(key).where.push(`${r.name.replace(/^\d+[a-z]?-/, '')}@${r.width}`);
  }
}
for (const fail of [true, false]) {
  const g = [...groups.values()].filter((x) => FAIL.includes(x.type) === fail).sort((a, b) => b.where.length - a.where.length);
  lines.push('', fail ? `TO FIX (${g.length})` : `NOTES: touch areas under 44 px (${g.length})`);
  for (const x of g) lines.push(`  ${x.type} · ${x.el} · ${x.detail} · ${x.where.slice(0, 6).join(', ')}${x.where.length > 6 ? ` … (${x.where.length})` : ''}`);
}
writeFileSync(join(OUT, 'summary.txt'), lines.join('\n') + '\n');
console.log('\n' + lines.join('\n'));
console.log(`\nScreenshots and results: ${OUT}`);
process.exit(failing.length ? 1 : 0);

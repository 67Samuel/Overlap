import { CONFIG } from './config.js';
import { parseAvailability, rulesToSlots, describeDays, EXAMPLES } from './smartfill.js';

/* ═══════════════════════════ helpers ═══════════════════════════ */
const APP_NAME = CONFIG.APP_NAME || 'Overlap';
const app = document.getElementById('app');
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VIEWER_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const isTouch = window.matchMedia('(pointer: coarse)').matches;
const mobileMQ = window.matchMedia('(max-width: 859px)');
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WD_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MAX_DAYS = 62;

const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode etc. */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

function rid(n = 10) {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => abc[x % abc.length]).join('');
}

async function sha256(s) {
  if (!crypto.subtle) return 'plain:' + s;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);

function fmtTime(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
function fmtHour(min) {
  return new Date(2000, 0, 1, Math.floor(min / 60) % 24).toLocaleTimeString([], { hour: 'numeric' });
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

function hue(name) {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
const initials = (name) => (name.trim().split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).map((w) => [...w][0]).slice(0, 2).join('') || name.trim()[0] || '?').toUpperCase();

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

const I = {
  arrow: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M16 6l-4-4-4 4M12 2v13"/></svg>',
  link: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
  pointer: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0-1.5a1.5 1.5 0 0 1 3 0V11m0-1a1.5 1.5 0 0 1 3 0v4.5a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.6-2.2L4.3 15a1.6 1.6 0 0 1 2.5-2L9 15"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>',
};
const LOGO = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="12" cy="16" r="9" fill="var(--accent)"/><circle cx="20" cy="16" r="9" fill="var(--heat)" fill-opacity=".85"/></svg>';

/* ═══════════════════════════ backends ═══════════════════════════ */
function localBackend() {
  const KEY = 'overlap:demo-db';
  let db = store.get(KEY, null) || { events: {}, participants: {} };
  const read = () => { const d = store.get(KEY, null); if (d) db = d; return db; };
  const write = () => store.set(KEY, db);
  const listeners = new Set();
  window.addEventListener('storage', (e) => { if (e.key === KEY) listeners.forEach((f) => f()); });
  const pub = ({ pin_hash, ...p }) => p;

  return {
    mode: 'demo',
    async createEvent(ev) {
      read();
      db.events[ev.id] = { ...ev, created_at: new Date().toISOString() };
      db.participants[ev.id] = [];
      write();
      return ev.id;
    },
    async getEvent(id) { return read().events[id] || null; },
    async listParticipants(id) { return (read().participants[id] || []).map(pub); },
    async save(id, name, pin, slots) {
      read();
      if (!db.events[id]) throw new Error('Event not found');
      const clean = (name || '').trim();
      if (!clean || clean.length > 60) throw new Error('Please enter a name (max 60 characters)');
      const list = db.participants[id] || (db.participants[id] = []);
      const h = pin ? await sha256(pin) : null;
      const now = new Date().toISOString();
      let p = list.find((x) => x.name.toLowerCase() === clean.toLowerCase());
      if (!p) {
        p = { id: rid(16), name: clean, slots: slots || [], pin_hash: h, created_at: now, updated_at: now };
        list.push(p);
      } else {
        if (p.pin_hash && p.pin_hash !== h) throw new Error('Incorrect password for this name');
        if (slots) { p.slots = slots; p.updated_at = now; }
      }
      write();
      return pub(p);
    },
    subscribe(id, cb) { listeners.add(cb); return () => listeners.delete(cb); },
  };
}

async function cloudBackend() {
  const V = '13.5.1';
  const { initializeApp } = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`);
  const fs = await import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`);
  const { getFirestore, doc, getDoc, getDocs, collection, onSnapshot, writeBatch, serverTimestamp } = fs;
  const db = getFirestore(initializeApp(CONFIG.FIREBASE));

  // A participant's id is derived from their name, so one name = one row.
  const pidFor = async (name) => (await sha256('name:' + name.trim().toLowerCase())).slice(0, 32);
  // The "lock" proves you know the password. It lives in a doc nobody can read;
  // the security rules only let you write a participant row if you re-write the
  // identical lock in the same batch (see firestore.rules).
  const lockFor = (eventId, pid, pin) => sha256(`lock:${eventId}:${pid}:${pin || ''}`);
  const toPart = (d) => {
    const x = d.data();
    return { id: d.id, name: x.name, slots: x.slots || [], created: x.createdAt?.toMillis?.() ?? Date.now() };
  };
  const cache = new Map(); // eventId -> participants from the live listener

  return {
    mode: 'cloud',
    async createEvent(ev) {
      const { id, ...rest } = ev;
      const b = writeBatch(db);
      b.set(doc(db, 'events', id), { ...rest, createdAt: serverTimestamp() });
      await b.commit();
      return id;
    },
    async getEvent(id) {
      const s = await getDoc(doc(db, 'events', id));
      if (!s.exists()) return null;
      const { createdAt, ...rest } = s.data();
      return { id, ...rest };
    },
    async listParticipants(id) {
      if (cache.has(id)) return cache.get(id);
      const s = await getDocs(collection(db, 'events', id, 'participants'));
      return s.docs.map(toPart).sort((a, b) => a.created - b.created);
    },
    async save(id, name, pin, slots) {
      const clean = (name || '').trim();
      if (!clean || clean.length > 60) throw new Error('Please enter a name (max 60 characters)');
      const pid = await pidFor(clean);
      const lock = await lockFor(id, pid, pin);
      const pRef = doc(db, 'events', id, 'participants', pid);
      const existing = await getDoc(pRef);
      const b = writeBatch(db);
      b.set(doc(db, 'events', id, 'locks', pid), { hash: lock, t: serverTimestamp() });
      if (existing.exists()) {
        const upd = { updatedAt: serverTimestamp() };
        if (slots) upd.slots = slots;
        b.update(pRef, upd);
      } else {
        b.set(pRef, { name: clean, slots: slots || [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
      try {
        await b.commit();
      } catch (e) {
        if (e && e.code === 'permission-denied') {
          throw new Error(existing.exists() ? 'That name is taken and the password doesn\'t match.' : 'Could not save — check the database rules.');
        }
        throw new Error(e?.message || 'Could not save');
      }
      const base = existing.exists() ? toPart(existing) : { id: pid, name: clean, slots: [], created: Date.now() };
      return { ...base, slots: slots || base.slots };
    },
    subscribe(id, cb) {
      const unsub = onSnapshot(collection(db, 'events', id, 'participants'), (s) => {
        cache.set(id, s.docs.map(toPart).sort((a, b) => a.created - b.created));
        cb();
      }, (err) => console.warn('Live updates unavailable:', err));
      return () => { unsub(); cache.delete(id); };
    },
  };
}

const backendReady = CONFIG.FIREBASE ? cloudBackend() : Promise.resolve(localBackend());

/* ═══════════════════════════ shell / router ═══════════════════════════ */
let cleanups = [];
function cleanup() { cleanups.forEach((f) => { try { f(); } catch { /* ignore */ } }); cleanups = []; }

function topbar(be, right = '') {
  const badge = be && be.mode === 'demo'
    ? '<span class="badge" title="Events are stored only in this browser. Add your Firebase config in config.js to share across devices.">Demo mode</span>'
    : '';
  return `<header class="topbar"><a class="brand" href="#/">${LOGO}<span>${esc(APP_NAME)}</span></a><div class="topbar-r">${badge}${right}</div></header>`;
}

async function route() {
  cleanup();
  $('#sheet').hidden = true;
  const m = location.hash.match(/^#\/e\/([A-Za-z0-9]+)/);
  try {
    if (m) await renderEvent(m[1]);
    else if (location.hash.startsWith('#/import')) await renderImport();
    else await renderHome();
  } catch (e) {
    console.error(e);
    app.innerHTML = `${topbar(null)}<main class="center-msg"><h1>Something went wrong</h1><p class="muted">${esc(e.message || e)}</p><a class="btn" href="#/">Back home</a></main>`;
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

function addRecent(ev) {
  const list = store.get('overlap:recent', []).filter((x) => x.id !== ev.id);
  list.unshift({ id: ev.id, name: ev.name, at: Date.now() });
  store.set('overlap:recent', list.slice(0, 6));
}

/* ═══════════════════════════ home / create ═══════════════════════════ */
const H = {
  mode: 'dates',
  dates: new Set(),
  weekdays: new Set([0, 1, 2, 3, 4]),
  month: startOfMonth(new Date()),
  start: 540, end: 1020, slot: 30, tz: VIEWER_TZ,
};

function timeOptions(from, to, sel) {
  let s = '';
  for (let m = from; m <= to; m += 30) {
    const label = m === 1440 ? 'Midnight (end of day)' : m === 0 ? 'Midnight' : fmtTime(m);
    s += `<option value="${m}"${m === sel ? ' selected' : ''}>${label}</option>`;
  }
  return s;
}

function tzOptions() {
  let tzs = [];
  try { tzs = Intl.supportedValuesOf('timeZone'); } catch { tzs = []; }
  if (!tzs.includes(VIEWER_TZ)) tzs.unshift(VIEWER_TZ);
  if (!tzs.includes('UTC')) tzs.push('UTC');
  return tzs.map((t) => `<option value="${esc(t)}"${t === H.tz ? ' selected' : ''}>${esc(t.replace(/_/g, ' '))}</option>`).join('');
}

function heroArt() {
  // decorative mini heatmap
  const vals = [
    [0, 1, 2, 1, 0, 0], [1, 3, 4, 3, 1, 0], [2, 4, 6, 5, 2, 1],
    [1, 3, 5, 6, 4, 1], [0, 2, 3, 3, 2, 0], [0, 1, 1, 2, 1, 0], [0, 0, 1, 1, 0, 0],
  ];
  let cells = '';
  for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
    const v = vals[c][r];
    cells += `<i style="--a:${(v / 6).toFixed(2)}"${v === 6 ? ' class="all"' : ''}></i>`;
  }
  return `<div class="hero-art" aria-hidden="true">
    <div class="ha-head">${WD.map((w) => `<span>${w[0]}</span>`).join('')}</div>
    <div class="ha-grid">${cells}</div>
    <div class="ha-tag">${I.star} Wed 2–3 PM · everyone's free</div>
  </div>`;
}

function recentHTML() {
  const list = store.get('overlap:recent', []);
  if (!list.length) return '';
  return `<div class="recent"><h3>Your recent events</h3><ul>${list.map((r) => `
    <li><a href="#/e/${esc(r.id)}"><span class="r-name">${esc(r.name)}</span><span class="r-date">${new Date(r.at).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>${I.chevR}</a></li>`).join('')}</ul></div>`;
}

async function renderHome() {
  const be = await backendReady;
  document.title = `${APP_NAME} — find a time that works for everyone`;
  app.innerHTML = `${topbar(be)}
  <main class="home">
    <section class="hero">
      <p class="eyebrow">Group scheduling without the email chain</p>
      <h1>Find the time that <span class="hl">works for everyone.</span></h1>
      <p class="lede">Pick some dates, share one link, and watch everyone's free time overlap as they fill it in. No sign-ups, no accounts, works great on phones.</p>
      <a class="import-link" href="#/import"><span class="w2m-dot"></span>Already have a when2meet? <b>Import it</b> ${I.arrow}</a>
      ${heroArt()}
      ${recentHTML()}
    </section>

    <form class="card create" id="create" novalidate>
      <div class="create-h"><h2>New event</h2><span class="muted">Takes about 20 seconds</span></div>
      <label class="field"><span>Event name</span>
        <input id="ev-name" maxlength="120" placeholder="e.g. Team offsite planning" autocomplete="off" enterkeyhint="done">
      </label>

      <div class="field"><span>Which days might work?</span>
        <div class="seg" role="tablist" id="mode-seg">
          <button type="button" role="tab" data-mode="dates" class="${H.mode === 'dates' ? 'on' : ''}">Specific dates</button>
          <button type="button" role="tab" data-mode="weekdays" class="${H.mode === 'weekdays' ? 'on' : ''}">Days of the week</button>
        </div>
      </div>
      <div id="days-picker"></div>

      <div class="field-row">
        <label class="field"><span>No earlier than</span><select id="t-start">${timeOptions(0, 1410, H.start)}</select></label>
        <label class="field"><span>No later than</span><select id="t-end">${timeOptions(30, 1440, H.end)}</select></label>
      </div>

      <div class="field-row">
        <div class="field"><span>Slot length</span>
          <div class="seg" id="slot-seg">${[15, 30, 60].map((s) => `<button type="button" data-slot="${s}" class="${H.slot === s ? 'on' : ''}">${s === 60 ? '1 hr' : s + ' min'}</button>`).join('')}</div>
        </div>
        <label class="field"><span>Time zone</span><select id="tz">${tzOptions()}</select></label>
      </div>

      <button class="btn primary big" type="submit" id="create-btn">Create event ${I.arrow}</button>
      <p class="form-err" id="form-err" role="alert"></p>
    </form>
  </main>`;

  const form = $('#create');
  $$('#mode-seg button').forEach((b) => b.addEventListener('click', () => {
    H.mode = b.dataset.mode;
    $$('#mode-seg button').forEach((x) => x.classList.toggle('on', x === b));
    renderPicker();
  }));
  $$('#slot-seg button').forEach((b) => b.addEventListener('click', () => {
    H.slot = +b.dataset.slot;
    $$('#slot-seg button').forEach((x) => x.classList.toggle('on', x === b));
  }));
  $('#t-start').addEventListener('change', (e) => { H.start = +e.target.value; });
  $('#t-end').addEventListener('change', (e) => { H.end = +e.target.value; });
  $('#tz').addEventListener('change', (e) => { H.tz = e.target.value; });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#form-err');
    err.textContent = '';
    const name = $('#ev-name').value.trim();
    const days = H.mode === 'dates' ? [...H.dates].sort() : [...H.weekdays].sort((a, b) => a - b);
    if (!name) { err.textContent = 'Give your event a name.'; $('#ev-name').focus(); return; }
    if (!days.length) { err.textContent = H.mode === 'dates' ? 'Pick at least one date on the calendar.' : 'Pick at least one day of the week.'; return; }
    if (H.end <= H.start) { err.textContent = '"No later than" must be after "No earlier than".'; return; }
    if ((H.end - H.start) % H.slot) { err.textContent = 'The time range must divide evenly into the slot length.'; return; }

    const ev = { id: rid(10), name, mode: H.mode, days, start_min: H.start, end_min: H.end, slot_min: H.slot, timezone: H.tz };
    const btn = $('#create-btn');
    btn.disabled = true;
    btn.innerHTML = 'Creating…';
    try {
      await be.createEvent(ev);
      addRecent(ev);
      H.dates.clear();
      location.hash = '#/e/' + ev.id;
    } catch (ex) {
      err.textContent = ex.message || 'Could not create the event.';
      btn.disabled = false;
      btn.innerHTML = `Create event ${I.arrow}`;
    }
  });

  renderPicker();
}

function renderPicker() {
  const host = $('#days-picker');
  if (!host) return;
  if (H.mode === 'dates') { host.innerHTML = calendarHTML(); wireCalendar(host); }
  else { host.innerHTML = weekdaysHTML(); wireWeekdays(host); }
}

const dateCountLabel = () => H.dates.size ? `${plural(H.dates.size, 'date')} selected` : 'Tap or drag across dates';

function calendarHTML() {
  const m = H.month;
  const y = m.getFullYear(), mo = m.getMonth();
  const offset = (new Date(y, mo, 1).getDay() + 6) % 7;
  const n = new Date(y, mo + 1, 0).getDate();
  const today = ymd(new Date());
  const atStart = startOfMonth(new Date()).getTime() >= m.getTime();
  let cells = '';
  for (let i = 0; i < offset; i++) cells += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const k = ymd(new Date(y, mo, d));
    cells += `<button type="button" class="day${H.dates.has(k) ? ' on' : ''}${k === today ? ' today' : ''}" data-d="${k}"${k < today ? ' disabled' : ''} aria-pressed="${H.dates.has(k)}">${d}</button>`;
  }
  return `<div class="cal">
    <div class="cal-h">
      <button type="button" class="icon-btn" data-nav="-1" aria-label="Previous month"${atStart ? ' disabled' : ''}>${I.chevL}</button>
      <b>${m.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b>
      <button type="button" class="icon-btn" data-nav="1" aria-label="Next month">${I.chevR}</button>
    </div>
    <div class="cal-wd">${WD.map((w) => `<span>${w.slice(0, 2)}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-f"><span class="cal-count">${dateCountLabel()}</span>
      <div class="chips"><button type="button" class="chip" data-quick="week">Next 7 days</button><button type="button" class="chip" data-quick="clear">Clear</button></div>
    </div>
  </div>`;
}

function wireCalendar(host) {
  const cal = $('.cal', host);
  $$('[data-nav]', cal).forEach((b) => b.addEventListener('click', () => {
    H.month = new Date(H.month.getFullYear(), H.month.getMonth() + Number(b.dataset.nav), 1);
    renderPicker();
  }));
  $$('[data-quick]', cal).forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.quick === 'clear') H.dates.clear();
    else {
      const d = new Date();
      for (let i = 0; i < 7; i++) H.dates.add(ymd(new Date(d.getFullYear(), d.getMonth(), d.getDate() + i)));
    }
    renderPicker();
  }));

  const grid = $('.cal-grid', cal);
  let drag = null;
  const apply = (btn) => {
    const k = btn.dataset.d;
    if (drag.add) {
      if (!H.dates.has(k) && H.dates.size >= MAX_DAYS) {
        if (!drag.warned) { toast(`Up to ${MAX_DAYS} dates per event`); drag.warned = true; }
        return;
      }
      H.dates.add(k);
    } else H.dates.delete(k);
    btn.classList.toggle('on', H.dates.has(k));
    btn.setAttribute('aria-pressed', H.dates.has(k));
    $('.cal-count', cal).textContent = dateCountLabel();
  };
  grid.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.day');
    if (!b || b.disabled || e.button > 0) return;
    e.preventDefault();
    drag = { add: !H.dates.has(b.dataset.d) };
    apply(b);
    try { grid.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });
  grid.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const b = el && el.closest && el.closest('.day');
    if (b && !b.disabled && grid.contains(b) && H.dates.has(b.dataset.d) !== drag.add) apply(b);
  });
  const end = () => { drag = null; };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);
  // keyboard (Enter / Space) produces a click with detail === 0
  grid.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    const b = e.target.closest('.day');
    if (!b || b.disabled) return;
    drag = { add: !H.dates.has(b.dataset.d) };
    apply(b);
    drag = null;
  });
}

function weekdaysHTML() {
  return `<div class="wd-box">
    <div class="wd-pick">${WD.map((w, i) => `<button type="button" class="wd${H.weekdays.has(i) ? ' on' : ''}" data-w="${i}" aria-pressed="${H.weekdays.has(i)}">${w}</button>`).join('')}</div>
    <div class="cal-f"><span class="muted">For recurring things — no specific dates.</span>
      <div class="chips"><button type="button" class="chip" data-quick="mf">Mon–Fri</button><button type="button" class="chip" data-quick="all">Every day</button></div>
    </div>
  </div>`;
}

function wireWeekdays(host) {
  $$('.wd', host).forEach((b) => b.addEventListener('click', () => {
    const i = +b.dataset.w;
    H.weekdays.has(i) ? H.weekdays.delete(i) : H.weekdays.add(i);
    b.classList.toggle('on', H.weekdays.has(i));
    b.setAttribute('aria-pressed', H.weekdays.has(i));
  }));
  $$('[data-quick]', host).forEach((b) => b.addEventListener('click', () => {
    H.weekdays = new Set(b.dataset.quick === 'mf' ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6]);
    renderPicker();
  }));
}

/* ═══════════════════════════ event page ═══════════════════════════ */
let E = null; // current event state

function colHead(c) {
  const v = E.ev.days[c];
  if (E.ev.mode === 'weekdays') return `<b>${WD[v]}</b>`;
  const d = parseYmd(v);
  return `<span>${d.toLocaleDateString([], { weekday: 'short' })}</span><b>${d.getDate()}</b><span>${d.toLocaleDateString([], { month: 'short' })}</span>`;
}
function colLong(c) {
  const v = E.ev.days[c];
  if (E.ev.mode === 'weekdays') return WD_LONG[v];
  return parseYmd(v).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}
function slotRange(i, len = 1) {
  const r = i % E.rows;
  const s = E.ev.start_min + r * E.ev.slot_min;
  return `${fmtTime(s)} – ${fmtTime(s + len * E.ev.slot_min)}`;
}
function eventSummary(ev) {
  if (ev.mode === 'weekdays') return ev.days.length === 7 ? 'Every day' : ev.days.map((d) => WD[d]).join(', ');
  const f = (s) => parseYmd(s).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return ev.days.length === 1
    ? parseYmd(ev.days[0]).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })
    : `${plural(ev.days.length, 'day')} · ${f(ev.days[0])} – ${f(ev.days[ev.days.length - 1])}`;
}

function gridHTML(kind) {
  const { ev, rows, cols } = E;
  const h = ev.slot_min === 15 ? 15 : ev.slot_min === 30 ? 22 : 36;
  let s = `<div class="grid-scroll"><div class="grid ${kind}${kind === 'edit' && E.paint ? ' paint' : ''}" style="--cols:${cols};--rows:${rows};--cell-h:${h}px">`;
  s += '<div class="g-corner"></div>';
  for (let c = 0; c < cols; c++) s += `<div class="g-col">${colHead(c)}</div>`;
  for (let r = 0; r < rows; r++) {
    const m = ev.start_min + r * ev.slot_min;
    const hr = m % 60 === 0;
    const label = hr || r === 0 ? `<span${r === 0 ? ' class="first"' : ''}>${hr ? fmtHour(m) : fmtTime(m)}</span>` : '';
    s += `<div class="g-time">${label}</div>`;
    const cls = `cell${hr ? ' hr' : ''}${r === 0 ? ' top' : ''}${r === rows - 1 ? ' bot' : ''}`;
    for (let c = 0; c < cols; c++) s += `<div class="${cls}" data-i="${c * rows + r}"></div>`;
  }
  return s + '</div></div>';
}

async function renderEvent(id) {
  const be = await backendReady;
  app.innerHTML = `${topbar(be)}<main class="center-msg"><div class="spinner"></div></main>`;
  const ev = await be.getEvent(id);
  if (!ev) {
    app.innerHTML = `${topbar(be)}<main class="center-msg"><h1>Event not found</h1>
      <p class="muted">The link might be mistyped, or the event was created in another browser while in demo mode.</p>
      <a class="btn primary" href="#/">Create a new event</a></main>`;
    return;
  }
  addRecent(ev);
  document.title = `${ev.name} · ${APP_NAME}`;

  const rows = Math.round((ev.end_min - ev.start_min) / ev.slot_min);
  E = {
    id, ev, be, rows, cols: ev.days.length, total: rows * ev.days.length,
    parts: [], me: null, mine: new Set(), excluded: new Set(),
    hover: null, pinned: null, tab: 'mine', save: 'idle', paint: true, G: null,
    qf: { open: false, text: '', rules: [], unknown: [], mode: 'add' }, undo: null,
  };

  const saved = store.get('overlap:me:' + id, null);
  if (saved) {
    try {
      const p = await be.save(id, saved.name, saved.pin, null);
      E.me = { name: p.name, pin: saved.pin };
      E.mine = new Set(p.slots || []);
    } catch { store.del('overlap:me:' + id); }
  }
  E.parts = await be.listParticipants(id);

  renderEventShell();
  renderMine();
  $('#group-grid').innerHTML = gridHTML('group');
  wireGroup($('#group-grid .grid'));
  updateGroup();

  const refresh = async () => {
    if (!E || E.id !== id) return;
    try { E.parts = await be.listParticipants(id); updateGroup(); } catch { /* offline — keep last state */ }
  };
  cleanups.push(be.subscribe(id, refresh));
  const onMQ = () => renderDetail();
  mobileMQ.addEventListener('change', onMQ);
  cleanups.push(() => mobileMQ.removeEventListener('change', onMQ));
  const onHide = () => { if (E && E.save === 'pending') doSave(); };
  window.addEventListener('pagehide', onHide);
  cleanups.push(() => { window.removeEventListener('pagehide', onHide); onHide(); clearTimeout(saveTimer); E = null; });
}

function renderEventShell() {
  const { ev, be } = E;
  const canShare = isTouch && navigator.share;
  const tzNote = ev.timezone !== VIEWER_TZ
    ? `<p class="tz-note">Times are shown in <b>${esc(ev.timezone.replace(/_/g, ' '))}</b> — you seem to be in ${esc(VIEWER_TZ.replace(/_/g, ' '))}.</p>`
    : '';
  app.innerHTML = `${topbar(be)}
  <main class="event">
    <section class="ev-head">
      <div class="ev-title">
        <p class="eyebrow">${esc(eventSummary(ev))} · ${fmtTime(ev.start_min)} – ${ev.end_min === 1440 ? 'midnight' : fmtTime(ev.end_min)}</p>
        <h1>${esc(ev.name)}</h1>
        ${tzNote}
      </div>
      <button class="btn" id="share">${canShare ? I.share + ' Share' : I.link + ' Copy link'}</button>
    </section>

    <nav class="tabs" role="tablist">
      <button role="tab" data-tab="mine" class="on">Your times</button>
      <button role="tab" data-tab="group">Group <span class="pill" id="count-pill">0</span></button>
      <button role="tab" data-tab="best">Best times</button>
    </nav>

    <div class="layout" data-tab="mine">
      <section class="pane card" id="pane-mine"></section>
      <section class="pane card" id="pane-group">
        <div class="pane-h">
          <div><h2>Group availability</h2><p class="muted" id="group-sub"></p></div>
          <div class="legend" id="legend"></div>
        </div>
        <div id="group-grid"></div>
      </section>
      <aside class="pane side" id="pane-best">
        <div class="card detail" id="detail-card"></div>
        <div class="card"><h3 class="card-t">Best times</h3><div id="best"></div></div>
        <div class="card"><h3 class="card-t">Responses <span class="pill" id="resp-n">0</span></h3><div id="people"></div></div>
      </aside>
    </div>
  </main>`;

  $('#share').addEventListener('click', shareLink);
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  const sheet = $('#sheet');
  sheet.onclick = (e) => {
    if (e.target === sheet || e.target.closest('.sheet-x')) { E.pinned = null; markPinned(); renderDetail(); }
  };
}

function setTab(t) {
  E.tab = t;
  $('.layout').dataset.tab = t;
  $$('.tabs button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
  if (t !== 'group' && E.pinned != null) { E.pinned = null; markPinned(); renderDetail(); }
}

async function shareLink() {
  const url = location.href.split('#')[0] + '#/e/' + E.id;
  if (isTouch && navigator.share) {
    try { await navigator.share({ title: E.ev.name, text: `When are you free for “${E.ev.name}”?`, url }); } catch { /* cancelled */ }
    return;
  }
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = url; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
  }
  toast('Link copied — send it to your group');
}

/* ─────────── your availability ─────────── */
function renderMine() {
  const pane = $('#pane-mine');
  if (!E.me) {
    pane.innerHTML = `
      <div class="pane-h"><div><h2>Add your availability</h2><p class="muted">Just your name — no account needed.</p></div></div>
      <form id="signin" class="signin" novalidate>
        <label class="field"><span>Your name</span><input id="si-name" maxlength="60" autocomplete="given-name" enterkeyhint="next" placeholder="e.g. Alex"></label>
        <label class="field"><span>Password <i>(optional)</i></span><input id="si-pin" type="password" maxlength="64" autocomplete="off" enterkeyhint="go" placeholder="Stops others editing your times"></label>
        <p class="hint">Responded before? Use the same name (and password, if you set one) to edit.</p>
        <button class="btn primary big" type="submit">Continue ${I.arrow}</button>
        <p class="form-err" id="si-err" role="alert"></p>
      </form>`;
    $('#signin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = $('#si-name').value.trim();
      const pin = $('#si-pin').value;
      const err = $('#si-err');
      err.textContent = '';
      if (!name) { err.textContent = 'Enter your name to continue.'; $('#si-name').focus(); return; }
      const btn = e.submitter || $('#signin button[type=submit]');
      btn.disabled = true;
      try {
        const p = await E.be.save(E.id, name, pin, null);
        E.me = { name: p.name, pin };
        E.mine = new Set(p.slots || []);
        store.set('overlap:me:' + E.id, E.me);
        upsertPart(p);
        renderMine();
        updateGroup();
      } catch (ex) {
        err.textContent = ex.message || 'Could not sign in.';
        btn.disabled = false;
      }
    });
    return;
  }

  pane.innerHTML = `
    <div class="pane-h">
      <div><h2>Your availability</h2><p class="muted">${isTouch ? 'Tap or drag' : 'Click and drag'} to mark when you're free, ${esc(E.me.name)}.</p></div>
      <span class="save-state" id="save-state"></span>
    </div>
    <div class="toolbar">
      ${isTouch ? `<div class="seg small" id="touch-mode"><button type="button" data-m="paint" class="${E.paint ? 'on' : ''}">✎ Paint</button><button type="button" data-m="scroll" class="${E.paint ? '' : 'on'}">↕ Scroll</button></div>` : '<span class="legend-mine"><i></i> Free</span>'}
      <button type="button" class="btn sm qf-btn${E.qf.open ? ' on' : ''}" id="qf-toggle"><span aria-hidden="true">✨</span> Quick fill</button>
      <span class="spacer"></span>
      <button type="button" class="btn ghost sm" id="undo"${E.undo ? '' : ' hidden'}>Undo</button>
      <button type="button" class="btn ghost sm" id="clear">Clear</button>
      <button type="button" class="btn ghost sm" id="signout">Not ${esc(E.me.name)}?</button>
    </div>
    <div id="qf"></div>
    <div id="mine-grid">${gridHTML('edit')}</div>`;

  const grid = $('#mine-grid .grid');
  paintMine(grid);
  wireEditor(grid);
  setSave(E.save === 'pending' || E.save === 'saving' ? E.save : 'idle');

  $('#clear').addEventListener('click', () => {
    if (!E.mine.size) return;
    setUndo(E.mine);
    E.mine = new Set();
    paintMine(grid); queueSave(); updateGroup();
  });
  $('#undo').addEventListener('click', () => {
    if (!E.undo) return;
    E.mine = E.undo;
    setUndo(null);
    paintMine(grid); queueSave(); updateGroup();
  });
  $('#qf-toggle').addEventListener('click', () => {
    E.qf.open = !E.qf.open;
    renderQF();
    if (E.qf.open) $('#qf-text')?.focus({ preventScroll: true });
  });
  renderQF();
  $('#signout').addEventListener('click', () => {
    if (E.save === 'pending') doSave();
    store.del('overlap:me:' + E.id);
    E.me = null; E.mine = new Set(); E.save = 'idle';
    renderMine(); updateGroup();
  });
  $$('#touch-mode button').forEach((b) => b.addEventListener('click', () => {
    E.paint = b.dataset.m === 'paint';
    $$('#touch-mode button').forEach((x) => x.classList.toggle('on', x === b));
    grid.classList.toggle('paint', E.paint);
  }));
}

function paintMine(grid) {
  for (const el of grid.querySelectorAll('.cell')) el.classList.toggle('on', E.mine.has(+el.dataset.i));
  if (E.qf && E.qf.open) updateQFPreview();
}

function setUndo(prev) {
  E.undo = prev ? new Set(prev) : null;
  const b = $('#undo');
  if (b) b.hidden = !E.undo;
}

/* ─────────── quick fill ─────────── */
function qfCtx() {
  return {
    cols: E.ev.days.map((v) => (E.ev.mode === 'weekdays' ? { wd: v, date: null } : { wd: (parseYmd(v).getDay() + 6) % 7, date: v })),
    rows: E.rows, start_min: E.ev.start_min, slot_min: E.ev.slot_min,
  };
}
function qfResult() {
  const { add, remove } = rulesToSlots(E.qf.rules, qfCtx());
  const next = E.qf.mode === 'replace' ? new Set() : new Set(E.mine);
  add.forEach((i) => next.add(i));
  remove.forEach((i) => next.delete(i));
  return { next, add, remove };
}
const hrs = (n) => { const h = (n * E.ev.slot_min) / 60; return `${Math.round(h * 10) / 10} h`; };

function renderQF() {
  const host = $('#qf');
  if (!host) return;
  $('#qf-toggle')?.classList.toggle('on', E.qf.open);
  if (!E.qf.open) { host.innerHTML = ''; clearQFPreview(); return; }
  host.innerHTML = `
    <div class="qf">
      <div class="qf-in">
        <span class="qf-spark" aria-hidden="true">✨</span>
        <input id="qf-text" value="${esc(E.qf.text)}" autocomplete="off" spellcheck="false" enterkeyhint="done"
          placeholder="When are you free? e.g. weekdays after 6pm, Sunday 2–5pm" aria-label="Describe when you're free">
        <button type="button" class="icon-btn" id="qf-close" aria-label="Close quick fill">${I.x}</button>
      </div>
      <div class="qf-ex${E.qf.text ? ' hide' : ''}" id="qf-ex"><span>Try</span>${EXAMPLES.map((x) => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div id="qf-rules"></div>
      <div class="qf-foot">
        <div class="seg small" id="qf-mode">
          <button type="button" data-m="add" class="${E.qf.mode === 'add' ? 'on' : ''}">Add to my times</button>
          <button type="button" data-m="replace" class="${E.qf.mode === 'replace' ? 'on' : ''}">Replace them</button>
        </div>
        <span class="qf-count" id="qf-count"></span>
        <button type="button" class="btn primary sm" id="qf-apply">Apply</button>
      </div>
    </div>`;

  const input = $('#qf-text');
  let t = 0;
  const parse = () => {
    E.qf.text = input.value;
    const r = parseAvailability(E.qf.text);
    E.qf.rules = r.rules;
    E.qf.unknown = r.unknown;
    E.qf.fixes = r.fixes;
    $('#qf-ex').classList.toggle('hide', !!E.qf.text);
    renderQFRules();
  };
  input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(parse, 120); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); parse(); applyQF(); } });
  $$('#qf-ex [data-ex]').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.ex; parse(); }));
  $('#qf-close').addEventListener('click', () => { E.qf.open = false; renderQF(); });
  $$('#qf-mode button').forEach((b) => b.addEventListener('click', () => {
    E.qf.mode = b.dataset.m;
    $$('#qf-mode button').forEach((x) => x.classList.toggle('on', x === b));
    updateQFPreview();
  }));
  $('#qf-apply').addEventListener('click', applyQF);
  renderQFRules();
}

function timeOpts(sel, isEnd) {
  const vals = new Set();
  for (let m = isEnd ? 30 : 0; m <= (isEnd ? 1440 : 1410); m += 30) vals.add(m);
  vals.add(sel);
  return [...vals].sort((a, b) => a - b)
    .map((m) => `<option value="${m}"${m === sel ? ' selected' : ''}>${m === 1440 ? 'Midnight' : fmtTime(m)}</option>`).join('');
}

function renderQFRules() {
  const host = $('#qf-rules');
  if (!host) return;
  const R = E.qf.rules;
  host.innerHTML = `
    ${R.length ? `<div class="qf-list">${R.map((r, i) => `
      <div class="qf-rule${r.busy ? ' busy' : ''}" data-i="${i}">
        <button type="button" class="qf-kind" data-act="kind" title="Switch between free and busy">${r.busy ? 'Busy' : 'Free'}</button>
        <div class="qf-days">${r.dates
          ? `<span class="qf-date">${esc(describeDays(r))}</span>`
          : WD.map((w, d) => `<button type="button" class="qf-d${!r.days || r.days.includes(d) ? ' on' : ''}" data-act="day" data-d="${d}" aria-label="${WD_LONG[d]}" aria-pressed="${!r.days || r.days.includes(d)}">${w.slice(0, 2)}</button>`).join('')}</div>
        <div class="qf-time">
          <select data-act="start" aria-label="From">${timeOpts(r.start, false)}</select><span>–</span><select data-act="end" aria-label="Until">${timeOpts(r.end, true)}</select>
        </div>
        <button type="button" class="icon-btn qf-x" data-act="del" aria-label="Remove rule">${I.x}</button>
      </div>`).join('')}</div>` : ''}
    <div class="qf-actions">
      <button type="button" class="chip" id="qf-add">+ Add a rule</button>
      ${(E.qf.fixes || []).length ? `<span class="qf-unk">Read ${E.qf.fixes.slice(0, 3).map(([a, b]) => `“${esc(a)}” as <b>${esc(b)}</b>`).join(', ')}</span>` : ''}
      ${E.qf.unknown.length ? `<span class="qf-unk">Didn't understand ${E.qf.unknown.slice(0, 4).map((w) => `“${esc(w)}”`).join(', ')}</span>` : ''}
    </div>`;

  $('#qf-add').addEventListener('click', () => {
    const s0 = Math.floor(E.ev.start_min / 30) * 30;
    E.qf.rules.push({ days: [0, 1, 2, 3, 4], dates: null, start: s0, end: Math.min(1440, s0 + 120), busy: false });
    renderQFRules();
  });
  $$('.qf-rule', host).forEach((row) => {
    const r = E.qf.rules[+row.dataset.i];
    row.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.tagName === 'SELECT') return;
      if (b.dataset.act === 'kind') r.busy = !r.busy;
      if (b.dataset.act === 'del') E.qf.rules.splice(+row.dataset.i, 1);
      if (b.dataset.act === 'day') {
        const d = +b.dataset.d;
        const set = new Set(r.days || [0, 1, 2, 3, 4, 5, 6]);
        set.has(d) ? set.delete(d) : set.add(d);
        r.days = [...set].sort((a, c) => a - c);
      }
      renderQFRules();
    });
    $$('select', row).forEach((sel) => sel.addEventListener('change', () => {
      r[sel.dataset.act] = +sel.value;
      if (r.end <= r.start) { if (sel.dataset.act === 'start') r.end = Math.min(1440, r.start + 60); else r.start = Math.max(0, r.end - 60); }
      renderQFRules();
    }));
  });
  updateQFPreview();
}

function clearQFPreview() {
  for (const el of $$('#mine-grid .cell.pv-add, #mine-grid .cell.pv-del')) el.classList.remove('pv-add', 'pv-del');
}

function updateQFPreview() {
  const count = $('#qf-count');
  const apply = $('#qf-apply');
  if (!count) return;
  const { next, add } = qfResult();
  let plus = 0, minus = 0;
  for (const el of $$('#mine-grid .cell')) {
    const i = +el.dataset.i;
    const on = E.mine.has(i), will = next.has(i);
    el.classList.toggle('pv-add', !on && will);
    el.classList.toggle('pv-del', on && !will);
    if (!on && will) plus++;
    if (on && !will) minus++;
  }
  const hasFree = E.qf.rules.some((r) => !r.busy);
  if (!E.qf.rules.length) count.innerHTML = '';
  else if (hasFree && !add.size) count.innerHTML = `<span class="warn">None of these times fall within this event (${fmtTime(E.ev.start_min)} – ${E.ev.end_min === 1440 ? 'midnight' : fmtTime(E.ev.end_min)})</span>`;
  else if (!plus && !minus) count.textContent = 'Already matches your times';
  else count.innerHTML = `${plus ? `<b class="plus">+${hrs(plus)}</b>` : ''}${minus ? ` <b class="minus">−${hrs(minus)}</b>` : ''}`;
  apply.disabled = !plus && !minus;
}

function applyQF() {
  if (!E.qf.rules.length) return;
  const { next } = qfResult();
  const added = [...next].filter((i) => !E.mine.has(i)).length;
  if (!added && next.size === E.mine.size) return;
  setUndo(E.mine);
  E.mine = next;
  E.qf.open = false;
  renderQF();
  paintMine($('#mine-grid .grid'));
  queueSave();
  updateGroup();
  toast(added ? `Filled in ${hrs(added)} — tweak anything by dragging` : 'Updated your times');
}

function wireEditor(grid) {
  let drag = null;
  let raf = 0;
  const cellAt = (x, y) => {
    const el = document.elementFromPoint(x, y);
    const c = el && el.closest && el.closest('.cell');
    return c && grid.contains(c) ? +c.dataset.i : null;
  };
  const applyRect = () => {
    const R = E.rows;
    const c1 = Math.floor(drag.a / R), r1 = drag.a % R, c2 = Math.floor(drag.b / R), r2 = drag.b % R;
    const next = new Set(drag.snap);
    for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) {
      for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++) {
        const i = c * R + r;
        if (drag.add) next.add(i); else next.delete(i);
      }
    }
    E.mine = next;
    paintMine(grid);
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; updateGroup(); });
  };
  grid.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || e.button > 0) return;
    if (e.pointerType !== 'mouse' && !E.paint) return; // scroll mode on touch
    e.preventDefault();
    const i = +cell.dataset.i;
    drag = { a: i, b: i, add: !E.mine.has(i), snap: new Set(E.mine), id: e.pointerId };
    setUndo(null);
    try { grid.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    applyRect();
  });
  grid.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const i = cellAt(e.clientX, e.clientY);
    if (i == null || i === drag.b) return;
    drag.b = i;
    applyRect();
  });
  const end = () => { if (!drag) return; drag = null; queueSave(); updateGroup(); };
  grid.addEventListener('pointerup', end);
  grid.addEventListener('pointercancel', end);
}

let saveTimer = 0;
function queueSave() { clearTimeout(saveTimer); setSave('pending'); saveTimer = setTimeout(doSave, 500); }
async function doSave() {
  clearTimeout(saveTimer);
  if (!E || !E.me) return;
  const ctx = E;
  const slots = [...ctx.mine].sort((a, b) => a - b);
  setSave('saving');
  try {
    const p = await ctx.be.save(ctx.id, ctx.me.name, ctx.me.pin, slots);
    if (E !== ctx) return;
    upsertPart(p);
    if (E.save === 'saving') setSave('saved');
  } catch (ex) {
    if (E !== ctx) return;
    setSave('error');
    toast(ex.message || 'Could not save — check your connection');
  }
}
function setSave(s) {
  if (!E) return;
  E.save = s;
  const el = $('#save-state');
  if (!el) return;
  el.className = 'save-state ' + s;
  el.textContent = { idle: '', pending: 'Unsaved…', saving: 'Saving…', saved: 'Saved', error: 'Not saved' }[s];
}
function upsertPart(p) {
  const i = E.parts.findIndex((x) => x.id === p.id || x.name.toLowerCase() === p.name.toLowerCase());
  if (i >= 0) E.parts[i] = { ...E.parts[i], ...p }; else E.parts.push(p);
}

/* ─────────── group availability ─────────── */
function groupData() {
  const parts = E.parts.map((p) => ({ ...p, slots: p.slots || [] }));
  if (E.me) {
    const k = E.me.name.toLowerCase();
    const idx = parts.findIndex((p) => p.name.toLowerCase() === k);
    const mine = { name: E.me.name, slots: [...E.mine], me: true };
    if (idx >= 0) parts[idx] = { ...parts[idx], ...mine }; else parts.push(mine);
  }
  const incl = parts.filter((p) => !E.excluded.has(p.name.toLowerCase()));
  const sets = incl.map((p) => new Set(p.slots.filter((i) => i >= 0 && i < E.total)));
  const counts = new Array(E.total).fill(0);
  sets.forEach((s) => s.forEach((i) => { counts[i]++; }));
  return { parts, incl, sets, counts, n: incl.length };
}

function updateGroup() {
  if (!E || !$('#group-grid .grid')) return;
  const G = E.G = groupData();
  const max = Math.max(G.n, 1);
  for (const el of $$('#group-grid .cell')) {
    const i = +el.dataset.i;
    const n = G.counts[i];
    el.style.setProperty('--a', (n / max).toFixed(3));
    el.classList.toggle('all', G.n > 1 && n === G.n);
  }
  markPinned();
  $('#legend').innerHTML = G.n
    ? `<span>0/${G.n}</span><i class="bar"></i><span>${G.n}/${G.n}</span>`
    : '';
  $('#group-sub').textContent = G.parts.length
    ? `${plural(G.parts.length, 'response')}${E.excluded.size ? ` · ${G.n} shown` : ''} · ${isTouch ? 'tap' : 'hover'} a slot for details`
    : 'No responses yet — share the link to get started.';
  $('#count-pill').textContent = G.parts.length;
  $('#resp-n').textContent = G.parts.length;
  renderPeople(G);
  renderBest(G);
  renderDetail();
}

function markPinned() {
  for (const el of $$('#group-grid .cell.pinned')) el.classList.remove('pinned');
  if (E.pinned != null) {
    const el = $(`#group-grid .cell[data-i="${E.pinned}"]`);
    if (el) el.classList.add('pinned');
  }
}

function wireGroup(grid) {
  grid.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const c = e.target.closest('.cell');
    if (!c) return;
    E.hover = +c.dataset.i;
    renderDetail();
  });
  grid.addEventListener('pointerleave', () => { if (E.hover != null) { E.hover = null; renderDetail(); } });
  grid.addEventListener('click', (e) => {
    const c = e.target.closest('.cell');
    if (!c) return;
    const i = +c.dataset.i;
    E.pinned = E.pinned === i ? null : i;
    markPinned();
    renderDetail();
  });
}

function whoList(list, cls) {
  if (!list.length) return '<p class="muted small">Nobody</p>';
  return `<ul class="who-list ${cls}">${list.map((p) => `<li><span class="avatar xs" style="--h:${hue(p.name)}">${esc(initials(p.name))}</span>${esc(p.name)}${p.me ? ' <em>(you)</em>' : ''}</li>`).join('')}</ul>`;
}

function detailHTML(i, closable) {
  const G = E.G;
  if (i == null) {
    return `<div class="detail-empty">${I.pointer}<p>${isTouch ? 'Tap' : 'Hover over'} a slot in the group grid to see exactly who's free.</p></div>`;
  }
  const yes = [], no = [];
  G.incl.forEach((p, k) => (G.sets[k].has(i) ? yes : no).push(p));
  const c = Math.floor(i / E.rows);
  return `${closable ? `<button class="sheet-x icon-btn" aria-label="Close">${I.x}</button>` : ''}
    <p class="eyebrow">${esc(colLong(c))} · ${slotRange(i)}</p>
    <h3 class="detail-n"><span><b>${yes.length}</b>/${G.n} available</span>${G.n > 1 && yes.length === G.n ? ' <span class="tag-all">Everyone</span>' : ''}</h3>
    <div class="who"><div><h4>Available</h4>${whoList(yes, 'yes')}</div><div><h4>Unavailable</h4>${whoList(no, 'no')}</div></div>`;
}

function renderDetail() {
  if (!E || !E.G) return;
  const card = $('#detail-card');
  if (card) card.innerHTML = detailHTML(E.pinned ?? E.hover, false);
  const sheet = $('#sheet');
  if (E.pinned != null && mobileMQ.matches) {
    sheet.innerHTML = `<div class="sheet-inner">${detailHTML(E.pinned, true)}</div>`;
    sheet.hidden = false;
  } else sheet.hidden = true;
}

function renderPeople(G) {
  const host = $('#people');
  if (!G.parts.length) { host.innerHTML = '<p class="muted small">Nobody yet. Be the first to add your times!</p>'; return; }
  host.innerHTML = `<ul class="people">${G.parts.map((p) => {
    const k = p.name.toLowerCase();
    const hrs = (p.slots.length * E.ev.slot_min) / 60;
    return `<li><button type="button" class="person${E.excluded.has(k) ? ' off' : ''}" data-p="${esc(k)}" aria-pressed="${!E.excluded.has(k)}">
      <span class="avatar" style="--h:${hue(p.name)}">${esc(initials(p.name))}</span>
      <span class="pname">${esc(p.name)}${p.me ? ' <em>(you)</em>' : ''}</span>
      <span class="pmeta">${hrs ? (Math.round(hrs * 10) / 10) + ' h' : '—'}</span></button></li>`;
  }).join('')}</ul><p class="hint">Tap a name to hide or show them in the group view.</p>`;

  $$('.person', host).forEach((b) => {
    const k = b.dataset.p;
    b.addEventListener('click', () => {
      E.excluded.has(k) ? E.excluded.delete(k) : E.excluded.add(k);
      updateGroup();
    });
    b.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      const p = E.G.parts.find((x) => x.name.toLowerCase() === k);
      if (!p) return;
      const s = new Set(p.slots);
      const grid = $('#group-grid .grid');
      grid.classList.add('focus');
      for (const el of grid.querySelectorAll('.cell')) el.classList.toggle('hl', s.has(+el.dataset.i));
    });
    b.addEventListener('pointerleave', () => $('#group-grid .grid')?.classList.remove('focus'));
  });
}

function bestTimes(G) {
  const out = [];
  if (!G.n) return out;
  for (let c = 0; c < E.cols; c++) {
    let run = null;
    for (let r = 0; r <= E.rows; r++) {
      const i = c * E.rows + r;
      const key = r < E.rows && G.counts[i] > 0 ? G.sets.map((s) => (s.has(i) ? 1 : 0)).join('') : null;
      if (run && key === run.key) { run.len++; continue; }
      if (run) out.push(run);
      run = key ? { i, len: 1, key, count: G.counts[i] } : null;
    }
  }
  out.sort((a, b) => b.count - a.count || b.len - a.len || a.i - b.i);
  return out.slice(0, 6);
}

function renderBest(G) {
  const host = $('#best');
  const list = bestTimes(G);
  if (!list.length) {
    host.innerHTML = '<p class="muted small">Once people add their times, the best overlaps will show up here.</p>';
    return;
  }
  host.innerHTML = `<ol class="best">${list.map((b) => {
    const names = G.incl.filter((p, k) => b.key[k] === '1').map((p) => p.name);
    const all = G.n > 1 && b.count === G.n;
    return `<li><button type="button" class="best-item${all ? ' all' : ''}" data-i="${b.i}">
      <span class="best-when"><b>${esc(colLong(Math.floor(b.i / E.rows)))}</b><span>${slotRange(b.i, b.len)}</span></span>
      <span class="best-n">${all ? I.star : ''}${b.count}/${G.n}</span>
      <small class="best-who">${esc(names.join(', '))}</small>
    </button></li>`;
  }).join('')}</ol>`;
  $$('.best-item', host).forEach((b) => b.addEventListener('click', () => {
    if (mobileMQ.matches) setTab('group');
    E.pinned = +b.dataset.i;
    markPinned();
    renderDetail();
    $(`#group-grid .cell[data-i="${E.pinned}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
  }));
}

/* ═══════════════════════════ import from when2meet ═══════════════════════════ */
// Normalised import format (same shape the bookmarklet produces):
//   { n: eventName, t: [unixSeconds per slot], p: [[personName, [slotIndex, ...]], ...] }

const W2M_LINK = /when2meet\.com\/\?(\d+-[A-Za-z0-9]+)/;

function decodeHtmlEntities(s) {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
}
function unescapeJsString(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g, (_, c) => {
    if (c[0] === 'u' || c[0] === 'x') return String.fromCharCode(parseInt(c.slice(1), 16));
    return { n: '\n', t: '\t', r: '' }[c] ?? c;
  });
}

// Parse the raw HTML of a when2meet event page.
function parseWhen2meetHtml(html) {
  const times = [], names = [], ids = [], avail = [];
  let m;
  const reT = /TimeOfSlot\[(\d+)\]\s*=\s*(\d+)/g;
  while ((m = reT.exec(html))) times[+m[1]] = +m[2];
  const reN = /PeopleNames\[(\d+)\]\s*=\s*(['"])((?:\\.|(?!\2)[^\\])*)\2/g;
  while ((m = reN.exec(html))) names[+m[1]] = decodeHtmlEntities(unescapeJsString(m[3]));
  const reI = /PeopleIDs\[(\d+)\]\s*=\s*(\d+)/g;
  while ((m = reI.exec(html))) ids[+m[1]] = m[2];
  const reA = /AvailableAtSlot\[(\d+)\]\.push\(\s*(\d+)\s*\)/g;
  while ((m = reA.exec(html))) (avail[+m[1]] ||= []).push(m[2]);

  if (!times.filter(Boolean).length) {
    throw new Error("Couldn't find any time slots in that page. Make sure it's a when2meet event page, or try the bookmark button instead.");
  }
  let name = '';
  const nm = html.match(/id=["']NewEventNameDiv["'][^>]*>([\s\S]*?)<(?:br|\/div)/i);
  if (nm) name = decodeHtmlEntities(nm[1].replace(/<[^>]+>/g, '')).trim();
  if (!name) {
    const tm = html.match(/<title>([\s\S]*?)<\/title>/i);
    name = tm ? decodeHtmlEntities(tm[1]).replace(/\s*-?\s*when2meet\s*-?\s*/i, '').trim() : '';
  }
  const people = names.map((n, i) => [n, []]);
  avail.forEach((list, s) => (list || []).forEach((id) => {
    const k = ids.indexOf(id);
    if (k >= 0 && people[k]) people[k][1].push(s);
  }));
  return { n: name, t: times, p: people.filter(Boolean) };
}

const b64urlDecode = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

// Bookmarklet that runs on a when2meet page and opens this app's import screen with the data.
function bookmarkletCode() {
  const target = location.origin + location.pathname + '#/import?d=';
  const src = `(function(){try{if(typeof TimeOfSlot==='undefined'||typeof AvailableAtSlot==='undefined'){alert('Open a when2meet event page first, then click this bookmark.');return;}`
    + `var ids=PeopleIDs.map(String),el=document.getElementById('NewEventNameDiv');`
    + `var d={v:1,n:el?el.innerText.split('\\n')[0].trim():document.title,t:TimeOfSlot.map(Number),p:PeopleNames.map(function(n){return[n,[]];})};`
    + `AvailableAtSlot.forEach(function(a,s){(a||[]).forEach(function(id){var k=ids.indexOf(String(id));if(k>=0)d.p[k][1].push(s);});});`
    + `var b=btoa(unescape(encodeURIComponent(JSON.stringify(d)))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');`
    + `window.open(${JSON.stringify(target)}+b,'_blank');}catch(e){alert('Import failed: '+e.message);}})();`;
  return 'javascript:' + encodeURIComponent(src);
}

// Turn when2meet data into an Overlap event + participants, in a chosen time zone.
function buildImport(W, tz, mode) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const local = W.t.map((ts) => {
    if (!ts) return null;
    const p = Object.fromEntries(fmt.formatToParts(new Date(ts * 1000)).map((x) => [x.type, x.value]));
    const date = `${p.year}-${p.month}-${p.day}`;
    return { date, min: (Number(p.hour) % 24) * 60 + Number(p.minute), wd: (parseYmd(date).getDay() + 6) % 7 };
  });
  const sorted = [...new Set(W.t.filter(Boolean))].sort((a, b) => a - b);
  let step = Infinity;
  for (let i = 1; i < sorted.length; i++) step = Math.min(step, sorted[i] - sorted[i - 1]);
  const slot = [15, 30, 60].includes(step / 60) ? step / 60 : 15;

  const keyOf = (l) => (mode === 'weekdays' ? l.wd : l.date);
  const valid = local.filter(Boolean);
  const days = [...new Set(valid.map(keyOf))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (days.length > MAX_DAYS) throw new Error(`That event spans ${days.length} days — Overlap supports up to ${MAX_DAYS}.`);
  const start = Math.min(...valid.map((l) => l.min));
  const end = Math.min(1440, Math.max(...valid.map((l) => l.min)) + slot);
  const rows = Math.round((end - start) / slot);

  const indexOf = local.map((l) => {
    if (!l) return -1;
    const r = (l.min - start) / slot;
    return Number.isInteger(r) && r >= 0 && r < rows ? days.indexOf(keyOf(l)) * rows + r : -1;
  });

  const seen = new Map();
  const people = W.p.map(([rawName, idx]) => {
    let name = String(rawName || '').trim().slice(0, 56) || 'Guest';
    const k = name.toLowerCase();
    const n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    if (n > 1) name = `${name} (${n})`;
    const slots = [...new Set((idx || []).map((i) => indexOf[i]).filter((i) => i >= 0))].sort((a, b) => a - b);
    return { name, slots };
  });

  return {
    ev: { name: (W.n || 'Imported from when2meet').slice(0, 120), mode, days, start_min: start, end_min: end, slot_min: slot, timezone: tz },
    people,
  };
}

const IMP = { data: null, tz: VIEWER_TZ, mode: 'dates', name: '' };

async function renderImport() {
  const be = await backendReady;
  document.title = `Import from when2meet · ${APP_NAME}`;
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (q.get('d')) {
    try {
      setImportData(JSON.parse(b64urlDecode(q.get('d'))));
    } catch { toast('That import link looks damaged — try the bookmark again.'); }
    history.replaceState(null, '', location.pathname + location.search + '#/import');
  }
  const proxy = (CONFIG.WHEN2MEET_PROXY || '').replace(/\/+$/, '');

  app.innerHTML = `${topbar(be)}
  <main class="import">
    <a class="back" href="#/">${I.chevL} Back</a>
    <h1>Import from when2meet</h1>
    <p class="lede">Bring over an existing when2meet event — its dates, times and everyone's availability — into a new ${esc(APP_NAME)} event.</p>
    <div id="imp-body"></div>
  </main>`;

  const body = $('#imp-body');
  if (IMP.data) { renderImportPreview(body, be); return; }

  body.innerHTML = `
    <section class="card imp-step">
      <h2>Paste the when2meet link</h2>
      <form id="imp-link" class="imp-row" novalidate>
        <input id="imp-url" class="text-in" inputmode="url" autocomplete="off" placeholder="https://www.when2meet.com/?12345678-AbCdE">
        <button class="btn primary" type="submit">Import ${I.arrow}</button>
      </form>
      <p class="form-err" id="imp-err" role="alert"></p>
      ${proxy ? '' : `<p class="hint">Pasting a link needs a small free helper that isn't set up yet (see the README, step 3). Meanwhile, use one of the options below — they work without any setup.</p>`}
    </section>

    <details class="card imp-step" ${proxy ? '' : 'open'}>
      <summary><h2>Option B · One-click bookmark <span class="tag">Computer</span></h2></summary>
      <ol class="steps-list">
        <li>Drag this button to your browser's bookmarks bar:
          <a class="bookmarklet" id="bm" href="#" draggable="true">↗ Send to ${esc(APP_NAME)}</a></li>
        <li>Open your when2meet event.</li>
        <li>Click the <b>Send to ${esc(APP_NAME)}</b> bookmark — this page opens with everything filled in.</li>
      </ol>
      <p class="hint">Can't drag? Right-click the button → copy link, then add a new bookmark and paste it as the URL.</p>
    </details>

    <details class="card imp-step">
      <summary><h2>Option C · Paste the page source <span class="tag">Any device</span></h2></summary>
      <ol class="steps-list">
        <li>Open the when2meet event. On a computer press <kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>U</kbd> to view the source. On a phone, put <code>view-source:</code> in front of the link (works in Chrome on Android).</li>
        <li>Select all, copy, and paste it here.</li>
      </ol>
      <textarea id="imp-src" class="text-in area" placeholder="Paste the page source here…" spellcheck="false"></textarea>
      <button class="btn" id="imp-src-btn" type="button">Read page source</button>
      <p class="form-err" id="imp-src-err" role="alert"></p>
    </details>`;

  const bm = $('#bm');
  bm.href = bookmarkletCode();
  bm.addEventListener('click', (e) => { e.preventDefault(); toast('Drag this button to your bookmarks bar'); });

  $('#imp-link').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#imp-err');
    err.textContent = '';
    const url = $('#imp-url').value.trim();
    const m = url.match(W2M_LINK);
    if (!m) { err.textContent = 'That doesn\'t look like a when2meet event link (it should contain "when2meet.com/?").'; return; }
    if (!proxy) { err.textContent = 'Link import isn\'t set up on this site yet — use Option B or C below.'; $$('details.imp-step').forEach((d) => { d.open = true; }); return; }
    const btn = e.submitter || $('#imp-link button');
    btn.disabled = true; btn.textContent = 'Fetching…';
    try {
      const r = await fetch(`${proxy}/?url=${encodeURIComponent('https://www.when2meet.com/?' + m[1])}`);
      if (!r.ok) throw new Error(`when2meet returned an error (${r.status}). Check the link.`);
      setImportData(parseWhen2meetHtml(await r.text()));
      renderImportPreview(body, be);
    } catch (ex) {
      err.textContent = ex.message === 'Failed to fetch' ? 'Couldn\'t reach the import helper. Check WHEN2MEET_PROXY in config.js.' : ex.message;
      btn.disabled = false; btn.innerHTML = `Import ${I.arrow}`;
    }
  });

  $('#imp-src-btn').addEventListener('click', () => {
    const err = $('#imp-src-err');
    err.textContent = '';
    try {
      setImportData(parseWhen2meetHtml($('#imp-src').value));
      renderImportPreview(body, be);
      window.scrollTo(0, 0);
    } catch (ex) { err.textContent = ex.message; }
  });
}

function setImportData(W) {
  if (!W || !Array.isArray(W.t) || !Array.isArray(W.p)) throw new Error('Unrecognised data');
  // when2meet may store names HTML-escaped (e.g. "Tom &amp; Jerry") — normalise them
  const clean = (x) => (/&[#a-z0-9]+;/i.test(x) ? decodeHtmlEntities(x) : String(x ?? ''));
  W = { ...W, n: clean(W.n), p: W.p.map(([n, idx]) => [clean(n), idx]) };
  IMP.data = W;
  IMP.name = W.n || '';
  // when2meet "days of the week" events use placeholder dates far in the past
  const first = Math.min(...W.t.filter(Boolean));
  IMP.mode = new Date(first * 1000).getUTCFullYear() < 2005 ? 'weekdays' : 'dates';
}

function renderImportPreview(body, be) {
  let built;
  try { built = buildImport({ ...IMP.data, n: IMP.name }, IMP.tz, IMP.mode); }
  catch (ex) { body.innerHTML = `<section class="card"><p class="form-err">${esc(ex.message)}</p><button class="btn" id="imp-reset">Start over</button></section>`; $('#imp-reset').onclick = () => { IMP.data = null; route(); }; return; }
  const { ev, people } = built;
  const withTimes = people.filter((p) => p.slots.length).length;
  const tzOpts = (() => { const keep = H.tz; H.tz = IMP.tz; const o = tzOptions(); H.tz = keep; return o; })();

  body.innerHTML = `
    <section class="card imp-preview">
      <div class="imp-ok">✓ Found ${plural(IMP.data.t.filter(Boolean).length, 'time slot')} and ${people.length} ${people.length === 1 ? 'person' : 'people'}</div>
      <label class="field"><span>Event name</span><input id="imp-name" maxlength="120" value="${esc(ev.name)}"></label>
      <div class="field-row">
        <div class="field"><span>Import as</span>
          <div class="seg" id="imp-mode">
            <button type="button" data-m="dates" class="${IMP.mode === 'dates' ? 'on' : ''}">Specific dates</button>
            <button type="button" data-m="weekdays" class="${IMP.mode === 'weekdays' ? 'on' : ''}">Days of the week</button>
          </div>
        </div>
        <label class="field"><span>Time zone</span><select id="imp-tz">${tzOpts}</select></label>
      </div>
      <p class="hint">Times are converted into this time zone. If the hours below look shifted, pick the time zone the when2meet event was made in.</p>

      <div class="imp-summary">
        <div><span class="eyebrow">Days</span><b>${esc(eventSummary(ev))}</b></div>
        <div><span class="eyebrow">Times</span><b>${fmtTime(ev.start_min)} – ${ev.end_min === 1440 ? 'midnight' : fmtTime(ev.end_min)}</b></div>
        <div><span class="eyebrow">Slots</span><b>${ev.slot_min} min</b></div>
      </div>

      <h3 class="card-t">People <span class="pill">${people.length}</span></h3>
      ${people.length ? `<ul class="imp-people">${people.map((p) => `<li><span class="avatar xs" style="--h:${hue(p.name)}">${esc(initials(p.name))}</span>${esc(p.name)}<small>${p.slots.length ? Math.round(p.slots.length * ev.slot_min / 6) / 10 + ' h' : 'no times'}</small></li>`).join('')}</ul>` : '<p class="muted small">Nobody has responded on when2meet yet — the event will be created empty.</p>'}
      ${people.length ? '<p class="hint">Imported people won\'t have passwords, so anyone using their name can edit their times — just like when2meet without a password.</p>' : ''}

      <button class="btn primary big" id="imp-go">Create ${esc(APP_NAME)} event${withTimes ? ` with ${plural(withTimes, 'response')}` : ''} ${I.arrow}</button>
      <p class="form-err" id="imp-go-err" role="alert"></p>
      <button class="btn ghost sm" id="imp-reset" type="button">Start over</button>
    </section>`;

  $('#imp-name').addEventListener('input', (e) => { IMP.name = e.target.value; });
  $$('#imp-mode button').forEach((b) => b.addEventListener('click', () => { IMP.mode = b.dataset.m; renderImportPreview(body, be); }));
  $('#imp-tz').addEventListener('change', (e) => { IMP.tz = e.target.value; renderImportPreview(body, be); });
  $('#imp-reset').addEventListener('click', () => { IMP.data = null; route(); });

  $('#imp-go').addEventListener('click', async () => {
    const btn = $('#imp-go');
    const err = $('#imp-go-err');
    err.textContent = '';
    const finalEv = { ...ev, id: rid(10), name: (IMP.name || '').trim() || 'Imported from when2meet' };
    btn.disabled = true;
    try {
      btn.textContent = 'Creating event…';
      await be.createEvent(finalEv);
      addRecent(finalEv);
      const failed = [];
      for (let i = 0; i < people.length; i++) {
        btn.textContent = `Adding people… ${i + 1}/${people.length}`;
        try { await be.save(finalEv.id, people[i].name, '', people[i].slots); } catch { failed.push(people[i].name); }
      }
      IMP.data = null;
      location.hash = '#/e/' + finalEv.id;
      setTimeout(() => toast(failed.length ? `Imported, but couldn't add: ${failed.join(', ')}` : 'Imported from when2meet 🎉', 3500), 400);
    } catch (ex) {
      err.textContent = ex.message || 'Import failed.';
      btn.disabled = false;
      btn.innerHTML = `Try again ${I.arrow}`;
    }
  });
}

route();

import { CONFIG } from './config.js';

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
const initials = (name) => name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();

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
    if (m) await renderEvent(m[1]); else await renderHome();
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
      <span class="spacer"></span>
      <button type="button" class="btn ghost sm" id="clear">Clear</button>
      <button type="button" class="btn ghost sm" id="signout">Not ${esc(E.me.name)}?</button>
    </div>
    <div id="mine-grid">${gridHTML('edit')}</div>`;

  const grid = $('#mine-grid .grid');
  paintMine(grid);
  wireEditor(grid);
  setSave(E.save === 'pending' || E.save === 'saving' ? E.save : 'idle');

  $('#clear').addEventListener('click', () => {
    if (!E.mine.size) return;
    E.mine = new Set();
    paintMine(grid); queueSave(); updateGroup();
  });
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

route();

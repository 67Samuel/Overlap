import { CONFIG } from './config.js';
import { parseAvailability, rulesToSlots, describeDays, EXAMPLES } from './smartfill.js';
import { startUpdates, setUpdateGuard, startServiceWorker } from './updates.js';

/* ═══════════════════════════ helpers ═══════════════════════════ */
const APP_NAME = CONFIG.APP_NAME || 'Overlap';
const HOME_TITLE = `${APP_NAME} — Free Group Scheduling & Availability Finder`;
const HOME_EXTRA = document.getElementById('home-extra')?.outerHTML || '';
const HOME_HERO = document.querySelector('.hero')?.outerHTML || '';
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
const SLOT_MIN = 15;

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
  const h = Math.floor(m / 60) % 24;
  return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
}
function fmtHour(min) {
  const h = Math.floor(min / 60) % 24;
  return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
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
  grip: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  install: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11M8 10l4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>',
  google: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.92h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.38z"/><path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.39l-3.24-2.51c-.9.6-2.05.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.59A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.41 13.94a6 6 0 0 1 0-3.88V7.47H3.06a10 10 0 0 0 0 9.06l3.35-2.59z"/><path fill="#EA4335" d="M12 6.06c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.97 3.05 14.7 2 12 2a10 10 0 0 0-8.94 5.47l3.35 2.59C7.2 7.82 9.4 6.06 12 6.06z"/></svg>',
};
const LOGO = '<svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="12" cy="16" r="9" fill="var(--accent)"/><circle cx="20" cy="16" r="9" fill="var(--heat)" fill-opacity=".85"/></svg>';

/* ═══════════════════════════ auth state ═══════════════════════════ */
const MAX_MY_LINKS = 500;
const AUTH = { user: null, ready: false };
let authWaiters = [];
let CURRENT_BE = null;

function whenAuthReady() {
  return AUTH.ready ? Promise.resolve(AUTH.user) : new Promise((resolve) => authWaiters.push(resolve));
}
function settleAuth(user) {
  const first = !AUTH.ready;
  AUTH.user = user || null;
  AUTH.ready = true;
  authWaiters.splice(0).forEach((resolve) => resolve(AUTH.user));
  onAuthSettled(first);
}
function accountLabel(user) {
  return user?.displayName || user?.email || 'Account';
}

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
  const [{ initializeApp }, fs, au] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
  ]);
  const { getFirestore, doc, getDoc, getDocs, collection, onSnapshot, writeBatch, serverTimestamp, setDoc, updateDoc, deleteDoc, arrayUnion, arrayRemove } = fs;
  const { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut, deleteUser, reauthenticateWithPopup } = au;
  const app = initializeApp(CONFIG.FIREBASE);
  const db = getFirestore(app);
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  let authUser = null;
  let linksUid = null;
  let linksCache = null;
  const userRef = (uid) => doc(db, 'users', uid);
  const linksChanged = () => window.dispatchEvent(new Event('overlap:links'));
  const readLinks = (data) => Array.isArray(data?.links) ? data.links.filter((x) => typeof x === 'string') : [];
  const fullError = () => new Error(`Your My links list is full (${MAX_MY_LINKS}). Remove a link before adding another.`);

  onAuthStateChanged(auth, (user) => {
    authUser = user || null;
    linksUid = null;
    linksCache = null;
    settleAuth(authUser);
  });

  async function getMyLinks(fresh = false) {
    if (!authUser) return [];
    if (!fresh && linksUid === authUser.uid && linksCache) return linksCache.slice();
    const s = await getDoc(userRef(authUser.uid));
    const links = readLinks(s.data()).slice(0, MAX_MY_LINKS);
    linksUid = authUser.uid;
    linksCache = links;
    return links.slice();
  }

  async function addMyLink(id) {
    if (!authUser) return false;
    const cached = linksUid === authUser.uid && linksCache ? linksCache : null;
    if (cached) {
      if (cached.includes(id)) return false;
      if (cached.length >= MAX_MY_LINKS) throw fullError();
    }
    try {
      await setDoc(userRef(authUser.uid), { links: arrayUnion(id) }, { merge: true });
    } catch (e) {
      if (e?.code === 'permission-denied') throw fullError();
      throw e;
    }
    if (cached) cached.push(id);
    linksChanged();
    return true;
  }

  async function removeMyLink(id) {
    if (!authUser) return false;
    try {
      await updateDoc(userRef(authUser.uid), { links: arrayRemove(id) });
    } catch (e) {
      if (e?.code !== 'not-found') throw e;
    }
    if (linksUid === authUser.uid && linksCache) linksCache = linksCache.filter((x) => x !== id);
    linksChanged();
    return true;
  }

  async function removeMyLinks(ids) {
    if (!authUser || !ids.length) return;
    try {
      await updateDoc(userRef(authUser.uid), { links: arrayRemove(...ids) });
    } catch (e) {
      if (e?.code !== 'not-found') throw e;
    }
    if (linksUid === authUser.uid && linksCache) linksCache = linksCache.filter((x) => !ids.includes(x));
    linksChanged();
  }

  async function signInGoogle() {
    try {
      return await signInWithPopup(auth, provider);
    } catch (e) {
      const code = e?.code || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await signInWithRedirect(auth, provider);
        return null;
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
      if (code === 'auth/configuration-not-found' || code === 'auth/operation-not-allowed') {
        throw new Error('Google sign-in is not enabled for this Firebase project yet.');
      }
      if (code === 'auth/unauthorized-domain') throw new Error('This domain is not authorized for sign-in yet.');
      throw new Error(e?.message || 'Could not sign in.');
    }
  }

  async function deleteAccount() {
    const u = auth.currentUser;
    if (!u) return;
    try {
      await reauthenticateWithPopup(u, provider);
    } catch (e) {
      if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') {
        throw new Error('Account deletion was cancelled.');
      }
      throw new Error(e?.message || 'Could not confirm your identity.');
    }
    await deleteDoc(userRef(u.uid)).catch((e) => { if (e?.code !== 'not-found') throw e; });
    await deleteUser(u);
  }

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
    getMyLinks,
    async isMyLink(id) { return (await getMyLinks(false)).includes(id); },
    addMyLink,
    removeMyLink,
    removeMyLinks,
    signInGoogle,
    async signOutUser() { await signOut(auth); },
    deleteAccount,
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

/* ═══════════════════════════ install (PWA) ═══════════════════════════ */
const INSTALL_DISMISS_KEY = 'overlap:install-dismissed';
const INSTALL_COOLDOWN = 14 * 24 * 60 * 60 * 1000;
const standaloneMQ = window.matchMedia('(display-mode: standalone)');
const PWA = { prompt: null, installed: false, ready: false };

function isStandalone() {
  return standaloneMQ.matches || window.navigator.standalone === true;
}
function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function installDismissed() {
  return Number(store.get(INSTALL_DISMISS_KEY, 0)) > Date.now();
}
function markInstallDismissed() {
  store.set(INSTALL_DISMISS_KEY, Date.now() + INSTALL_COOLDOWN);
}
function canInstall() {
  return PWA.ready && !PWA.installed && !isStandalone() && !installDismissed()
    && Boolean(PWA.prompt || typeof navigator.install === 'function' || isIos());
}
function installButtonHTML() {
  return `<button class="btn ghost sm install-btn" type="button" data-install-app${canInstall() ? '' : ' hidden'} aria-label="Install app" title="Install app">${I.install}<span class="install-label">Install app</span></button>`;
}
function syncInstallUI() {
  const show = canInstall();
  $$('[data-install-app]').forEach((btn) => {
    if (!show && document.activeElement === btn) {
      document.querySelector('.brand')?.focus({ preventScroll: true });
    }
    btn.hidden = !show;
  });
}
function finishInstall() {
  PWA.installed = true;
  PWA.prompt = null;
  syncInstallUI();
  toast('Overlap installed');
}
function openInstallHelp() {
  showSheet(`
    <button class="sheet-x icon-btn" type="button" aria-label="Close">${I.x}</button>
    <div class="auth-sheet">
      <p class="eyebrow">Install ${esc(APP_NAME)}</p>
      <h2 id="install-title">Add ${esc(APP_NAME)} to your Home Screen</h2>
      <p class="muted">Open it like any other app, with a full-screen view and quicker access.</p>
      <ol class="steps-list install-steps">
        <li>Tap <b>Share</b> in your browser toolbar.</li>
        <li>Choose <b>Add to Home Screen</b>.</li>
        <li>Tap <b>Add</b> to finish.</li>
      </ol>
      <button class="btn ghost sm" id="install-dismiss" type="button">Not now</button>
    </div>`, { kind: 'install', labelledby: 'install-title' });
  $('#install-dismiss')?.addEventListener('click', () => {
    markInstallDismissed();
    closeSheet();
    syncInstallUI();
  });
}
async function startInstall() {
  if (!canInstall()) return;
  if (PWA.prompt) {
    const promptEvent = PWA.prompt;
    PWA.prompt = null;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        finishInstall();
      } else {
        markInstallDismissed();
        syncInstallUI();
      }
    } catch (err) {
      console.warn('Install prompt failed:', err);
      toast('Could not start installation');
      syncInstallUI();
    }
    return;
  }
  if (typeof navigator.install === 'function') {
    try {
      await navigator.install();
      finishInstall();
    } catch (err) {
      if (err?.name === 'AbortError') {
        toast('Installation cancelled');
      } else {
        console.warn('Install failed:', err);
        toast('Could not start installation');
      }
    }
    return;
  }
  if (isIos()) openInstallHelp();
}
function initInstall() {
  if (isStandalone()) PWA.installed = true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    PWA.prompt = event;
    syncInstallUI();
  });
  window.addEventListener('appinstalled', finishInstall);
  standaloneMQ.addEventListener?.('change', syncInstallUI);
  document.addEventListener('click', (event) => {
    if (event.target.closest?.('[data-install-app]')) startInstall();
  });
  const reveal = () => setTimeout(() => { PWA.ready = true; syncInstallUI(); }, 500);
  if (document.readyState === 'complete') reveal();
  else window.addEventListener('load', reveal, { once: true });
}

/* ═══════════════════════════ shell / router ═══════════════════════════ */
let cleanups = [];
function cleanup() { cleanups.forEach((f) => { try { f(); } catch { /* ignore */ } }); cleanups = []; }

function accountHTML(be) {
  if (!be || be.mode !== 'cloud' || !AUTH.ready) return '';
  if (!AUTH.user) return '<button class="btn ghost sm acct-signin" type="button" data-auth-action="signin">Sign in</button>';
  const label = accountLabel(AUTH.user);
  const onLinks = location.hash.startsWith('#/links');
  return `<a class="btn ghost sm acct-links${onLinks ? ' on' : ''}" href="#/links">My links</a>
    <button class="acct-avatar" type="button" data-auth-action="account" aria-label="Account: ${esc(label)}" title="${esc(label)}">${esc(initials(label))}</button>`;
}

function topbar(be, right = '') {
  CURRENT_BE = be;
  const badge = be && be.mode === 'demo'
    ? '<span class="badge" title="Events are stored only in this browser. Set FIREBASE in config.js to share across devices.">Demo mode</span>'
    : '';
  const account = be && be.mode === 'cloud' ? `<span id="account-slot" class="account-slot">${accountHTML(be)}</span>` : '';
  return `<header class="topbar"><a class="brand" href="#/">${LOGO}<span>${esc(APP_NAME)}</span></a><div class="topbar-r">${badge}${installButtonHTML()}${account}${right}</div></header>`;
}

function renderAccountSlot() {
  const slot = $('#account-slot');
  if (slot) slot.innerHTML = accountHTML(CURRENT_BE);
}

function onAuthSettled(first) {
  renderAccountSlot();
  refreshSaveSlot(true);
  if (first) return;
  const sheet = $('#sheet');
  if (sheet && sheet.open && sheet.dataset.kind === 'auth') closeSheet();
  if (location.hash.startsWith('#/links')) route();
}

function finishSheetClose() {
  const sheet = $('#sheet');
  if (!sheet) return;
  const cb = sheet._onClose;
  const opener = sheet._opener;
  sheet._onClose = null;
  sheet._opener = null;
  sheet.innerHTML = '';
  sheet.dataset.kind = '';
  sheet.removeAttribute('aria-labelledby');
  sheet.onclick = null;
  document.documentElement.classList.remove('sheet-open');
  if (cb) cb();
  if (opener && opener.isConnected && !sheet.open && document.activeElement === document.body) {
    opener.focus({ preventScroll: true });
  }
}

function showSheet(html, { kind = '', onClose = null, labelledby = '' } = {}) {
  const sheet = $('#sheet');
  if (!sheet) return;
  if (!sheet.open) sheet._opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  sheet.dataset.kind = kind;
  sheet._onClose = onClose;
  if (labelledby) sheet.setAttribute('aria-labelledby', labelledby);
  else sheet.removeAttribute('aria-labelledby');
  sheet.innerHTML = `<div class="sheet-inner">${html}</div>`;
  sheet.onclick = (e) => {
    if (e.target === sheet || e.target.closest('.sheet-x')) closeSheet();
  };
  if (!sheet.open) {
    sheet.showModal();
    document.documentElement.classList.add('sheet-open');
  } else {
    sheet.querySelector('.sheet-x')?.focus({ preventScroll: true });
  }
}

function closeSheet() {
  const sheet = $('#sheet');
  if (!sheet || !sheet.open) return;
  sheet.close();
  finishSheetClose();
}

function openSignInSheet() {
  if (!CURRENT_BE || CURRENT_BE.mode !== 'cloud') return;
  showSheet(`
    <button class="sheet-x icon-btn" type="button" aria-label="Close">${I.x}</button>
    <div class="auth-sheet">
      <p class="eyebrow">Optional account</p>
      <h2 id="auth-title">Keep your links in one list</h2>
      <p class="muted">Signing in keeps your links in one list. It does not make links permanent or private — anyone with a link can still open it, and every link remains subject to Overlap’s free storage cleanup.</p>
      <button class="btn primary big" id="google-signin" type="button">${I.google} Continue with Google</button>
      <p class="form-err" id="auth-err" role="alert"></p>
      <p class="hint">No account is needed to create an event or add your times.</p>
    </div>`, { kind: 'auth', labelledby: 'auth-title' });
  $('#google-signin').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const err = $('#auth-err');
    err.textContent = '';
    btn.disabled = true;
    try {
      const result = await CURRENT_BE.signInGoogle();
      if (result && result.user) {
        const sheet = $('#sheet');
        if (sheet && sheet.dataset.kind === 'auth') closeSheet();
      } else {
        const current = $('#google-signin');
        if (current) current.disabled = false;
      }
    } catch (ex) {
      if (err) err.textContent = ex.message || 'Could not sign in.';
      const current = $('#google-signin');
      if (current) current.disabled = false;
    }
  });
}

function openAccountSheet() {
  const u = AUTH.user;
  if (!u) { openSignInSheet(); return; }
  const label = accountLabel(u);
  const email = u.email && u.email !== label ? `<p class="muted small">${esc(u.email)}</p>` : '';
  showSheet(`
    <button class="sheet-x icon-btn" type="button" aria-label="Close">${I.x}</button>
    <div class="auth-sheet">
      <p class="eyebrow">Account</p>
      <div class="acct-id">
        <span class="avatar acct-avatar-lg" style="--h:${hue(label)}">${esc(initials(label))}</span>
        <div><h2 id="acct-title">${esc(label)}</h2>${email}</div>
      </div>
      <a class="btn primary big" href="#/links" id="acct-my-links">My links</a>
      <button class="btn big" id="acct-signout" type="button">Sign out</button>
      <div class="acct-danger">
        <button class="btn ghost sm danger-text" id="acct-delete" type="button">Delete account</button>
        <p class="hint">This deletes your account and saved list only. Links you created or joined are not deleted and remain subject to normal cleanup.</p>
      </div>
      <p class="form-err" id="acct-err" role="alert"></p>
    </div>`, { kind: 'auth', labelledby: 'acct-title' });
  $('#acct-my-links').addEventListener('click', closeSheet);
  $('#acct-signout').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await CURRENT_BE.signOutUser();
      closeSheet();
      toast('Signed out');
    } catch (ex) {
      btn.disabled = false;
      const err = $('#acct-err');
      if (err) err.textContent = ex.message || 'Could not sign out.';
    }
  });
  $('#acct-delete').addEventListener('click', openDeleteAccountSheet);
}

function openDeleteAccountSheet() {
  showSheet(`
    <button class="sheet-x icon-btn" type="button" aria-label="Close">${I.x}</button>
    <div class="auth-sheet">
      <p class="eyebrow">Delete account</p>
      <h2 id="delete-title">Delete your account?</h2>
      <p class="muted">This deletes your account and saved list only. Links you created or joined are not deleted and remain subject to normal cleanup.</p>
      <button class="btn primary big danger" id="delete-confirm" type="button">Delete account</button>
      <button class="btn big" id="delete-cancel" type="button">Keep account</button>
      <p class="form-err" id="delete-err" role="alert"></p>
      <p class="hint">Google will ask you to confirm it’s you before deleting the account.</p>
    </div>`, { kind: 'confirm', labelledby: 'delete-title' });
  $('#delete-cancel').addEventListener('click', openAccountSheet);
  $('#delete-confirm').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const err = $('#delete-err');
    btn.disabled = true;
    btn.textContent = 'Deleting…';
    try {
      await CURRENT_BE.deleteAccount();
      closeSheet();
      toast('Account deleted. Your links were not changed.');
    } catch (ex) {
      if (err) err.textContent = ex.message || 'Could not delete your account.';
      btn.disabled = false;
      btn.textContent = 'Delete account';
    }
  });
}

function openRemoveLinkSheet(id, onRemoved) {
  showSheet(`
    <button class="sheet-x icon-btn" type="button" aria-label="Close">${I.x}</button>
    <div class="auth-sheet">
      <p class="eyebrow">My links</p>
      <h2 id="remove-title">Remove this link from your list?</h2>
      <p class="muted">The shared link and everyone’s responses will not be changed.</p>
      <button class="btn primary big" id="remove-confirm" type="button">Remove from my links</button>
      <button class="btn big" id="remove-cancel" type="button">Cancel</button>
      <p class="form-err" id="remove-err" role="alert"></p>
    </div>`, { kind: 'confirm', labelledby: 'remove-title' });
  $('#remove-cancel').addEventListener('click', closeSheet);
  $('#remove-confirm').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const err = $('#remove-err');
    btn.disabled = true;
    btn.textContent = 'Removing…';
    try {
      await CURRENT_BE.removeMyLink(id);
      closeSheet();
      toast('Removed from My links. The shared link is unchanged.');
      if (onRemoved) onRemoved();
    } catch (ex) {
      if (err) err.textContent = ex.message || 'Could not remove the link.';
      btn.disabled = false;
      btn.textContent = 'Remove from my links';
    }
  });
}

async function autoSaveMyLink(id, { quiet = false } = {}) {
  if (!CURRENT_BE || CURRENT_BE.mode !== 'cloud' || !AUTH.user) return false;
  try {
    const added = await CURRENT_BE.addMyLink(id);
    if (added && !quiet) toast('Saved to My links');
    return added;
  } catch (ex) {
    if (!quiet) toast(ex.message || 'Could not add this link to My links');
    return false;
  }
}

document.addEventListener('click', (e) => {
  const trigger = e.target.closest('[data-auth-action]');
  if (!trigger) return;
  e.preventDefault();
  if (!CURRENT_BE || CURRENT_BE.mode !== 'cloud') return;
  if (trigger.dataset.authAction === 'signin') openSignInSheet();
  else if (trigger.dataset.authAction === 'account') openAccountSheet();
});
const sheetEl = $('#sheet');
if (sheetEl) {
  sheetEl.addEventListener('close', () => {
    if (!sheetEl.open) finishSheetClose();
  });
}

async function route() {
  cleanup();
  closeSheet();
  const m = location.hash.match(/^#\/e\/([A-Za-z0-9]+)/);
  try {
    if (m) await renderEvent(m[1]);
    else if (location.hash.startsWith('#/links')) await renderLinks();
    else if (location.hash.startsWith('#/import')) await renderImport();
    else await renderHome();
  } catch (e) {
    console.error(e);
    app.innerHTML = `${topbar(null)}<main class="center-msg"><h1>Something went wrong</h1><p class="muted">${esc(e.message || e)}</p><a class="btn" href="#/">Back home</a></main>`;
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

/* ═══════════════════════════ home / create ═══════════════════════════ */
const H = {
  mode: 'dates',
  dates: new Set(),
  weekdays: new Set([0, 1, 2, 3, 4]),
  month: startOfMonth(new Date()),
  start: 540, end: 1020, tz: VIEWER_TZ,
};

function timeOptions(from, to, sel) {
  let s = '';
  for (let m = from; m <= to; m += SLOT_MIN) {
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

async function renderHome() {
  const be = await backendReady;
  document.title = HOME_TITLE;
  app.innerHTML = `${topbar(be)}
  <main class="home">
    ${HOME_HERO}

    <form class="card create" id="create" novalidate>
      <div class="create-h"><h2>New event</h2><span class="muted">Takes about 20 seconds</span></div>
      <label class="field"><span>Event name</span>
        <input id="ev-name" maxlength="120" placeholder="e.g. Team offsite planning" autocomplete="off" enterkeyhint="done">
      </label>

      <div class="field"><span id="mode-label">Which days might work?</span>
        <div class="seg" role="group" aria-labelledby="mode-label" id="mode-seg">
          <button type="button" data-mode="dates" class="${H.mode === 'dates' ? 'on' : ''}" aria-pressed="${H.mode === 'dates'}">Specific dates</button>
          <button type="button" data-mode="weekdays" class="${H.mode === 'weekdays' ? 'on' : ''}" aria-pressed="${H.mode === 'weekdays'}">Days of the week</button>
        </div>
      </div>
      <div id="days-picker"></div>

      <div class="field-row">
        <label class="field"><span>No earlier than</span><select id="t-start">${timeOptions(0, 1440 - SLOT_MIN, H.start)}</select></label>
        <label class="field"><span>No later than</span><select id="t-end">${timeOptions(SLOT_MIN, 1440, H.end)}</select></label>
      </div>

      <label class="field"><span>Time zone</span><select id="tz">${tzOptions()}</select></label>

      <button class="btn primary big" type="submit" id="create-btn">Create event ${I.arrow}</button>
      <p class="form-err" id="form-err" role="alert"></p>
    </form>
  </main>
  ${HOME_EXTRA}`;

  const form = $('#create');
  $$('#mode-seg button').forEach((b) => b.addEventListener('click', () => {
    H.mode = b.dataset.mode;
    $$('#mode-seg button').forEach((x) => {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on);
    });
    renderPicker();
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
    if ((H.end - H.start) % SLOT_MIN) { err.textContent = 'The time range must use 15-minute increments.'; return; }

    const ev = { id: rid(10), name, mode: H.mode, days, start_min: H.start, end_min: H.end, slot_min: SLOT_MIN, timezone: H.tz };
    const btn = $('#create-btn');
    btn.disabled = true;
    btn.innerHTML = 'Creating…';
    try {
      await be.createEvent(ev);
      if (AUTH.user) await autoSaveMyLink(ev.id);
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

/* ═══════════════════════════ my links ═══════════════════════════ */
const LINKS_PAGE_SIZE = 12;
const LINKS_VIEW = { ids: [], items: [], page: 0, notice: '' };

async function renderLinks() {
  const be = await backendReady;
  document.title = `My links · ${APP_NAME}`;
  if (be.mode !== 'cloud') {
    app.innerHTML = `${topbar(be)}<main class="center-msg"><h1>My links</h1><p class="muted">Accounts need cloud sync. Set FIREBASE in config.js to collect links across devices.</p><a class="btn primary" href="#/">Create an event</a></main>`;
    return;
  }
  app.innerHTML = `${topbar(be)}<main class="center-msg"><div class="spinner" aria-hidden="true"></div><span class="visually-hidden">Loading…</span></main>`;
  await whenAuthReady();
  if (!AUTH.user) {
    app.innerHTML = `${topbar(be)}
      <main class="links-page">
        <header class="links-head">
          <div>
            <p class="eyebrow">Your links</p>
            <h1>My links</h1>
            <p class="muted">Sign in to collect links you create or join in one list. Accounts do not change how links work or how long they last.</p>
          </div>
        </header>
        <section class="card links-empty">
          <div class="links-empty-icon">${I.link}</div>
          <h2>Sign in to see your links</h2>
          <p class="muted">Signing in keeps your links in one list. It does not make links permanent or private.</p>
          <button class="btn primary" type="button" data-auth-action="signin">${I.google} Continue with Google</button>
        </section>
      </main>`;
    return;
  }
  try {
    LINKS_VIEW.ids = await be.getMyLinks(true);
    LINKS_VIEW.notice = '';
    await loadLinksPage(be, 0);
    paintLinksPage(be);
  } catch (ex) {
    app.innerHTML = `${topbar(be)}<main class="center-msg"><h1>Couldn’t load your links</h1><p class="muted">${esc(ex.message || 'Please try again.')}</p><button class="btn primary" id="links-retry" type="button">Try again</button></main>`;
    $('#links-retry')?.addEventListener('click', route);
  }
}

async function loadLinksPage(be, requestedPage) {
  let ids = LINKS_VIEW.ids;
  let page = Math.max(0, Math.min(requestedPage, Math.max(0, Math.ceil(ids.length / LINKS_PAGE_SIZE) - 1)));
  let missingCount = 0;
  while (true) {
    const ordered = [...ids].reverse();
    const slice = ordered.slice(page * LINKS_PAGE_SIZE, (page + 1) * LINKS_PAGE_SIZE);
    if (!slice.length) { LINKS_VIEW.page = 0; LINKS_VIEW.items = []; break; }
    const fetched = await Promise.all(slice.map(async (id) => ({ id, ev: await be.getEvent(id) })));
    const missing = fetched.filter((x) => !x.ev).map((x) => x.id);
    if (!missing.length) {
      LINKS_VIEW.page = page;
      LINKS_VIEW.items = fetched;
      break;
    }
    await be.removeMyLinks(missing);
    missingCount += missing.length;
    ids = ids.filter((id) => !missing.includes(id));
    LINKS_VIEW.ids = ids;
    const maxPage = Math.max(0, Math.ceil(ids.length / LINKS_PAGE_SIZE) - 1);
    if (page > maxPage) { page = maxPage; continue; }
    LINKS_VIEW.page = page;
    LINKS_VIEW.items = fetched.filter((x) => x.ev);
    break;
  }
  if (missingCount) {
    LINKS_VIEW.notice = `${plural(missingCount, 'link')} in your list ${missingCount === 1 ? 'is' : 'are'} no longer available. It may have been removed under Overlap’s free storage cleanup.`;
  }
}

function linkCardHTML({ id, ev }) {
  const time = `${fmtTime(ev.start_min)} – ${ev.end_min === 1440 ? 'midnight' : fmtTime(ev.end_min)}`;
  const tz = ev.timezone ? ` · ${esc(ev.timezone.replace(/_/g, ' '))}` : '';
  return `<article class="card link-card">
    <div class="link-card-main">
      <p class="eyebrow">${esc(eventSummary(ev))} · ${time}</p>
      <h2>${esc(ev.name)}</h2>
      <p class="muted small">${ev.mode === 'weekdays' ? 'Repeats weekly' : 'Specific dates'}${tz}</p>
    </div>
    <div class="link-card-actions">
      <button class="btn ghost sm" type="button" data-unlink="${esc(id)}">Remove</button>
      <a class="btn sm" href="#/e/${esc(id)}">Open ${I.arrow}</a>
    </div>
  </article>`;
}

function paintLinksPage(be) {
  const total = LINKS_VIEW.ids.length;
  const totalPages = Math.max(1, Math.ceil(total / LINKS_PAGE_SIZE));
  const page = Math.min(LINKS_VIEW.page, totalPages - 1);
  const start = total ? page * LINKS_PAGE_SIZE + 1 : 0;
  const end = Math.min(total, (page + 1) * LINKS_PAGE_SIZE);
  const cards = LINKS_VIEW.items.map(linkCardHTML).join('');
  app.innerHTML = `${topbar(be)}
    <main class="links-page">
      <header class="links-head">
        <div>
          <p class="eyebrow">${esc(accountLabel(AUTH.user))}</p>
          <h1>My links</h1>
          <p class="muted">Links you create or join while signed in collect here. Removing one only clears it from your list — the shared link and everyone’s responses stay exactly as they are.</p>
        </div>
        <a class="btn" href="#/">New event ${I.arrow}</a>
      </header>
      ${LINKS_VIEW.notice ? `<p class="links-notice" role="status">${esc(LINKS_VIEW.notice)}</p>` : ''}
      ${total ? `<div class="links-meta"><span>${start}–${end} of ${plural(total, 'saved link')}</span></div>
        <section class="links-list">${cards}</section>
        ${totalPages > 1 ? `<nav class="links-pager" aria-label="My links pages">
          <button class="btn sm" id="links-prev" type="button" ${page === 0 ? 'disabled' : ''}>${I.chevL} Previous</button>
          <span class="muted small">Page ${page + 1} of ${totalPages}</span>
          <button class="btn sm" id="links-next" type="button" ${page >= totalPages - 1 ? 'disabled' : ''}>Next ${I.chevR}</button>
        </nav>` : ''}`
        : `<section class="card links-empty">
          <div class="links-empty-icon">${I.link}</div>
          <h2>No saved links yet</h2>
          <p class="muted">Create an event, add your availability, or use “Save” on any event page. Links will collect here while you’re signed in.</p>
          <a class="btn primary" href="#/">Create an event ${I.arrow}</a>
        </section>`}
    </main>`;

  $$('[data-unlink]', app).forEach((btn) => btn.addEventListener('click', () => {
    const id = btn.dataset.unlink;
    openRemoveLinkSheet(id, async () => {
      LINKS_VIEW.ids = LINKS_VIEW.ids.filter((x) => x !== id);
      const maxPage = Math.max(0, Math.ceil(LINKS_VIEW.ids.length / LINKS_PAGE_SIZE) - 1);
      try {
        await loadLinksPage(be, Math.min(LINKS_VIEW.page, maxPage));
        paintLinksPage(be);
      } catch (ex) {
        toast(ex.message || 'Could not refresh your links');
        LINKS_VIEW.items = LINKS_VIEW.items.filter((x) => x.id !== id);
        paintLinksPage(be);
      }
    });
  }));
  $('#links-prev')?.addEventListener('click', () => goLinksPage(be, LINKS_VIEW.page - 1));
  $('#links-next')?.addEventListener('click', () => goLinksPage(be, LINKS_VIEW.page + 1));
}

async function goLinksPage(be, page) {
  try {
    await loadLinksPage(be, page);
    paintLinksPage(be);
  } catch (ex) {
    toast(ex.message || 'Could not load that page.');
  }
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
  let s = `<div class="grid-scroll"><div class="grid ${kind}" style="--cols:${cols};--rows:${rows};--cell-h:${h}px">`;
  s += '<div class="g-corner">Time</div>';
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
  app.innerHTML = `${topbar(be)}<main class="center-msg"><div class="spinner" aria-hidden="true"></div><span class="visually-hidden">Loading…</span></main>`;
  const ev = await be.getEvent(id);
  if (!ev) {
    app.innerHTML = `${topbar(be)}<main class="center-msg"><h1>Event not found</h1>
      <p class="muted">The link might be mistyped, or the event was created in another browser while in demo mode.</p>
      <a class="btn primary" href="#/">Create a new event</a></main>`;
    return;
  }
  document.title = `${ev.name} · ${APP_NAME}`;

  const rows = Math.round((ev.end_min - ev.start_min) / ev.slot_min);
  E = {
    id, ev, be, rows, cols: ev.days.length, total: rows * ev.days.length,
    parts: [], me: null, mine: new Set(), excluded: new Set(),
    hover: null, pinned: null, tab: 'mine', save: 'idle', G: null,
    qf: { open: false, text: '', rules: [], unknown: [], mode: 'add' }, undo: null,
    saved: false, savedLoaded: false, savedUid: null, linkTried: false,
  };

  const saved = store.get('overlap:me:' + id, null);
  if (saved) {
    try {
      const p = await be.save(id, saved.name, saved.pin, null);
      E.me = { name: p.name, pin: saved.pin };
      E.mine = new Set(p.slots || []);
      tryAutoLink(E);
    } catch { store.del('overlap:me:' + id); }
  }
  E.parts = await be.listParticipants(id);

  renderEventShell();
  refreshSaveSlot(true);
  renderMine();
  $('#group-grid').innerHTML = gridHTML('group');
  wireGroup($('#group-grid .grid'));
  updateGroup();

  const refresh = async () => {
    if (!E || E.id !== id) return;
    try { E.parts = await be.listParticipants(id); updateGroup(); } catch { /* offline — keep last state */ }
  };
  cleanups.push(be.subscribe(id, refresh));
  const onLinks = () => { if (E && E.id === id) refreshSaveSlot(true); };
  window.addEventListener('overlap:links', onLinks);
  cleanups.push(() => window.removeEventListener('overlap:links', onLinks));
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
      <div class="ev-actions">
        <span id="save-slot"></span>
        <button class="btn" id="share">${canShare ? I.share + ' Share' : I.link + ' Copy link'}</button>
      </div>
    </section>

    <nav class="tabs" role="tablist" aria-label="Event views">
      <button role="tab" data-tab="mine" class="on" aria-selected="true">Your times</button>
      <button role="tab" data-tab="group" aria-selected="false">Group <span class="pill" id="count-pill">0</span></button>
      <button role="tab" data-tab="best" aria-selected="false">Best times</button>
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
}

async function refreshSaveSlot(force = false) {
  const slot = $('#save-slot');
  if (!slot || !E) return;
  const ctx = E;
  if (ctx.be.mode !== 'cloud' || !AUTH.ready) { slot.innerHTML = ''; return; }
  if (!AUTH.user) { ctx.saved = false; ctx.savedLoaded = false; ctx.savedUid = null; slot.innerHTML = ''; return; }
  if (ctx.savedUid !== AUTH.user.uid) { ctx.savedUid = AUTH.user.uid; ctx.savedLoaded = false; ctx.saved = false; }
  if (force) ctx.savedLoaded = false;
  if (!ctx.savedLoaded) {
    const seq = (ctx._saveSeq = (ctx._saveSeq || 0) + 1);
    slot.innerHTML = `<button class="btn" type="button" disabled>${I.star} …</button>`;
    try {
      const saved = await ctx.be.isMyLink(ctx.id);
      if (E !== ctx || ctx._saveSeq !== seq) return;
      ctx.saved = saved;
      ctx.savedLoaded = true;
    } catch {
      if (E !== ctx || ctx._saveSeq !== seq) return;
      ctx.saved = false; ctx.savedLoaded = true; slot.innerHTML = ''; return;
    }
  }
  const current = $('#save-slot');
  if (!current || E !== ctx) return;
  current.innerHTML = `<button class="btn${ctx.saved ? ' saved' : ''}" id="save-link" type="button" aria-pressed="${ctx.saved}">${I.star} ${ctx.saved ? 'Saved' : 'Save'}</button>`;
  $('#save-link', current).onclick = () => toggleSaveLink(ctx);
}

async function toggleSaveLink(ctx) {
  if (!AUTH.user || ctx.be.mode !== 'cloud') return;
  if (ctx.saved) {
    openRemoveLinkSheet(ctx.id, async () => {
      ctx.saved = false; ctx.savedLoaded = true;
      if (E === ctx) await refreshSaveSlot();
    });
    return;
  }
  const btn = $('#save-link');
  if (btn) btn.disabled = true;
  try {
    await ctx.be.addMyLink(ctx.id);
    ctx.saved = true; ctx.savedLoaded = true;
    toast('Saved to My links');
  } catch (ex) {
    toast(ex.message || 'Could not add this link to My links');
  }
  if (E === ctx) await refreshSaveSlot();
}

function tryAutoLink(ctx) {
  if (!ctx || ctx.linkTried || !AUTH.user) return;
  ctx.linkTried = true;
  autoSaveMyLink(ctx.id, { quiet: true });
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
        tryAutoLink(E);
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
      <div><h2>Your availability</h2><p class="muted">${isTouch ? 'Drag to paint, use two fingers to scroll' : 'Click and drag'} to mark when you're free, ${esc(E.me.name)}.</p></div>
      <span class="save-state" id="save-state"></span>
    </div>
    <div class="toolbar">
      <span class="legend-mine"><i></i> Free</span>
      <button type="button" class="btn sm qf-btn${E.qf.open ? ' on' : ''}" id="qf-toggle" aria-describedby="qf-hint"><span aria-hidden="true">✨</span> Quick fill</button>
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
  if (!E.qf.open) {
    host.innerHTML = `<p class="hint qf-hint" id="qf-hint">Use quick fill to type when you're free in plain English — no dragging needed.</p>`;
    clearQFPreview();
    return;
  }
  host.innerHTML = `
    <div class="qf">
      <div class="qf-in">
        <span class="qf-spark" aria-hidden="true">✨</span>
        <div class="qf-field">
          <textarea id="qf-text" rows="1" autocomplete="off" spellcheck="false" enterkeyhint="done"
            placeholder="When are you free? e.g. weekdays after 6pm, Sunday 2–5pm" aria-label="Describe when you're free">${esc(E.qf.text)}</textarea>
        </div>
        <button type="button" class="icon-btn" id="qf-close" aria-label="Close quick fill">${I.x}</button>
      </div>
      <div class="qf-ex${E.qf.text ? ' hide' : ''}" id="qf-ex"><span>Try</span>${EXAMPLES.map((x) => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div id="qf-rules"></div>
      <div class="qf-foot">
        <div class="seg small" id="qf-mode" role="group" aria-label="How to apply these times">
          <button type="button" data-m="add" class="${E.qf.mode === 'add' ? 'on' : ''}" aria-pressed="${E.qf.mode === 'add'}">Add to my times</button>
          <button type="button" data-m="replace" class="${E.qf.mode === 'replace' ? 'on' : ''}" aria-pressed="${E.qf.mode === 'replace'}">Replace them</button>
        </div>
        <span class="qf-count" id="qf-count"></span>
        <button type="button" class="btn primary sm" id="qf-apply">Apply</button>
      </div>
    </div>`;

  const input = $('#qf-text');
  const field = input.closest('.qf-field');
  const syncSize = () => { field.dataset.text = input.value || input.placeholder; };
  syncSize();
  let t = 0;
  const parse = () => {
    E.qf.text = input.value;
    syncSize();
    const r = parseAvailability(E.qf.text);
    E.qf.rules = r.rules;
    E.qf.unknown = r.unknown;
    E.qf.fixes = r.fixes;
    $('#qf-ex').classList.toggle('hide', !!E.qf.text);
    renderQFRules();
  };
  input.addEventListener('input', () => { syncSize(); clearTimeout(t); t = setTimeout(parse, 120); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(t); parse(); applyQF(); } });
  $$('#qf-ex [data-ex]').forEach((b) => b.addEventListener('click', () => { input.value = b.dataset.ex; syncSize(); parse(); }));
  $('#qf-close').addEventListener('click', () => { E.qf.open = false; renderQF(); });
  $$('#qf-mode button').forEach((b) => b.addEventListener('click', () => {
    E.qf.mode = b.dataset.m;
    $$('#qf-mode button').forEach((x) => {
      const on = x === b;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on);
    });
    updateQFPreview();
  }));
  $('#qf-apply').addEventListener('click', applyQF);
  renderQFRules();
}

function timeOpts(sel, isEnd) {
  const vals = new Set();
  for (let m = isEnd ? SLOT_MIN : 0; m <= (isEnd ? 1440 : 1440 - SLOT_MIN); m += SLOT_MIN) vals.add(m);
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
    const s0 = Math.floor(E.ev.start_min / SLOT_MIN) * SLOT_MIN;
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
  const scroller = grid.closest('.grid-scroll');
  const touches = new Map();
  let drag = null;
  let scroll = null;
  let raf = 0;
  let momentum = 0;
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
  const stopMomentum = () => { cancelAnimationFrame(momentum); momentum = 0; };
  const glide = (vx, vy) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (Math.abs(vx) < 0.5 && Math.abs(vy) < 0.5) return;
    let px = vx, py = vy;
    const step = () => {
      if (Math.abs(px) < 0.25 && Math.abs(py) < 0.25) { momentum = 0; return; }
      scroller.scrollLeft += px;
      scroller.scrollTop += py;
      px *= 0.92; py *= 0.92;
      momentum = requestAnimationFrame(step);
    };
    momentum = requestAnimationFrame(step);
  };
  const centroid = (ids) => {
    let x = 0, y = 0;
    for (const id of ids) { const p = touches.get(id); x += p.x; y += p.y; }
    return { x: x / ids.length, y: y / ids.length };
  };
  const startPaint = (cell, pointerId) => {
    const i = +cell.dataset.i;
    drag = { a: i, b: i, add: !E.mine.has(i), snap: new Set(E.mine), id: pointerId };
    setUndo(null);
    applyRect();
  };
  const paintAt = (x, y) => {
    const i = cellAt(x, y);
    if (i == null || i === drag.b) return;
    drag.b = i;
    applyRect();
  };
  const finishPaint = (pointerId) => {
    if (!drag || (pointerId != null && drag.id !== pointerId)) return;
    drag = null;
    queueSave();
    updateGroup();
  };
  const cancelPaint = () => {
    if (!drag) return;
    E.mine = new Set(drag.snap);
    drag = null;
    paintMine(grid);
    updateGroup();
  };
  const finishScroll = () => {
    if (!scroll) return;
    const s = scroll;
    scroll = null;
    if (performance.now() - s.lastT < 80) glide(s.vx, s.vy);
  };

  scroller.addEventListener('wheel', stopMomentum, { passive: true });
  grid.addEventListener('pointerdown', (e) => {
    stopMomentum();
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { grid.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      if (touches.size === 1) {
        const cell = e.target.closest('.cell');
        if (cell) { e.preventDefault(); startPaint(cell, e.pointerId); }
      } else if (touches.size === 2) {
        e.preventDefault();
        cancelPaint();
        const ids = [...touches.keys()];
        const c = centroid(ids);
        scroll = {
          ids, x: c.x, y: c.y, left: scroller.scrollLeft, top: scroller.scrollTop,
          vx: 0, vy: 0, lastT: performance.now(),
        };
      }
      return;
    }
    const cell = e.target.closest('.cell');
    if (!cell || e.button > 0) return;
    e.preventDefault();
    try { grid.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    startPaint(cell, e.pointerId);
  });
  grid.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId);
      if (!t) return;
      t.x = e.clientX; t.y = e.clientY;
      if (scroll) {
        if (!scroll.ids.includes(e.pointerId)) return;
        const c = centroid(scroll.ids);
        const beforeL = scroller.scrollLeft, beforeT = scroller.scrollTop;
        scroller.scrollLeft = scroll.left - (c.x - scroll.x);
        scroller.scrollTop = scroll.top - (c.y - scroll.y);
        const now = performance.now();
        const dt = Math.max(1, now - scroll.lastT);
        scroll.vx = scroll.vx * 0.6 + ((scroller.scrollLeft - beforeL) / dt) * 16 * 0.4;
        scroll.vy = scroll.vy * 0.6 + ((scroller.scrollTop - beforeT) / dt) * 16 * 0.4;
        scroll.lastT = now;
        return;
      }
      if (drag && drag.id === e.pointerId && touches.size === 1) paintAt(e.clientX, e.clientY);
      return;
    }
    if (drag && e.pointerId === drag.id) paintAt(e.clientX, e.clientY);
  });
  const end = (e) => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId);
      if (scroll && scroll.ids.includes(e.pointerId)) finishScroll();
      if (drag && drag.id === e.pointerId) finishPaint(e.pointerId);
      return;
    }
    finishPaint(e.pointerId);
  };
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
    tryAutoLink(ctx);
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
    <h3 class="detail-n"${closable ? ' id="detail-title"' : ''}><span><b>${yes.length}</b>/${G.n} available</span>${G.n > 1 && yes.length === G.n ? ' <span class="tag-all">Everyone</span>' : ''}</h3>
    <div class="who"><div><h4>Available</h4>${whoList(yes, 'yes')}</div><div><h4>Unavailable</h4>${whoList(no, 'no')}</div></div>`;
}

function renderDetail() {
  if (!E || !E.G) return;
  const card = $('#detail-card');
  if (card) card.innerHTML = detailHTML(E.pinned ?? E.hover, false);
  const sheet = $('#sheet');
  if (sheet && sheet.open && sheet.dataset.kind && sheet.dataset.kind !== 'detail') return;
  if (E.pinned != null && mobileMQ.matches) {
    showSheet(detailHTML(E.pinned, true), {
      kind: 'detail',
      labelledby: 'detail-title',
      onClose: () => { if (E) { E.pinned = null; markPinned(); renderDetail(); } },
    });
  } else if (sheet && sheet.open && sheet.dataset.kind === 'detail') closeSheet();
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

function decodeHtmlEntities(s) {
  const t = document.createElement('textarea');
  t.innerHTML = s;
  return t.value;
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
  const srcSlot = [15, 30, 60].includes(step / 60) ? step / 60 : SLOT_MIN;

  const keyOf = (l) => (mode === 'weekdays' ? l.wd : l.date);
  const valid = local.filter(Boolean);
  const days = [...new Set(valid.map(keyOf))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (days.length > MAX_DAYS) throw new Error(`That event spans ${days.length} days — Overlap supports up to ${MAX_DAYS}.`);
  const start = Math.min(...valid.map((l) => l.min));
  const span = Math.max(...valid.map((l) => l.min + srcSlot)) - start;
  const end = Math.min(1440, start + Math.ceil(span / SLOT_MIN) * SLOT_MIN);
  const rows = Math.max(1, Math.round((end - start) / SLOT_MIN));

  const slotsOf = local.map((l) => {
    if (!l) return [];
    const c = days.indexOf(keyOf(l));
    if (c < 0) return [];
    const first = Math.max(0, Math.floor((l.min - start) / SLOT_MIN));
    const last = Math.min(rows - 1, Math.ceil((l.min + srcSlot - start) / SLOT_MIN) - 1);
    const out = [];
    for (let r = first; r <= last; r++) out.push(c * rows + r);
    return out;
  });

  const seen = new Map();
  const people = W.p.map(([rawName, idx]) => {
    let name = String(rawName || '').trim().slice(0, 56) || 'Guest';
    const k = name.toLowerCase();
    const n = (seen.get(k) || 0) + 1;
    seen.set(k, n);
    if (n > 1) name = `${name} (${n})`;
    const slots = [...new Set((idx || []).flatMap((i) => slotsOf[i] || []))].sort((a, b) => a - b);
    return { name, slots };
  });

  return {
    ev: { name: (W.n || 'Imported from when2meet').slice(0, 120), mode, days, start_min: start, end_min: end, slot_min: SLOT_MIN, timezone: tz },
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
      <h2>One-click bookmark <span class="tag">Computer</span></h2>
      <ol class="steps-list">
        <li>
          <p>Drag this button to your browser's bookmarks bar:</p>
          <a class="bookmarklet" id="bm" href="#" draggable="true" title="Drag to your bookmarks bar">${I.grip}<span>Send to ${esc(APP_NAME)}</span></a>
        </li>
        <li>Open your when2meet event.</li>
        <li>Click the <b>Send to ${esc(APP_NAME)}</b> bookmark — this page opens with everything filled in.</li>
      </ol>
      <p class="hint">Bookmarks bar hidden? Show it from your browser's View menu. Can't drag? Right-click the button → copy link, then add a bookmark with that URL.</p>
    </section>`;

  const bm = $('#bm');
  bm.href = bookmarkletCode();
  bm.addEventListener('click', (e) => { e.preventDefault(); toast('Drag this button to your bookmarks bar'); });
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
          <div class="seg" id="imp-mode" role="group" aria-label="Import as">
            <button type="button" data-m="dates" class="${IMP.mode === 'dates' ? 'on' : ''}" aria-pressed="${IMP.mode === 'dates'}">Specific dates</button>
            <button type="button" data-m="weekdays" class="${IMP.mode === 'weekdays' ? 'on' : ''}" aria-pressed="${IMP.mode === 'weekdays'}">Days of the week</button>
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
      let linkFailed = false;
      if (AUTH.user) {
        try { await CURRENT_BE.addMyLink(finalEv.id); } catch { linkFailed = true; }
      }
      const failed = [];
      for (let i = 0; i < people.length; i++) {
        btn.textContent = `Adding people… ${i + 1}/${people.length}`;
        try { await be.save(finalEv.id, people[i].name, '', people[i].slots); } catch { failed.push(people[i].name); }
      }
      IMP.data = null;
      location.hash = '#/e/' + finalEv.id;
      const msg = failed.length ? `Imported, but couldn't add: ${failed.join(', ')}`
        : linkFailed ? 'Imported — but could not add it to My links.' : 'Imported from when2meet 🎉';
      setTimeout(() => toast(msg, 3500), 400);
    } catch (ex) {
      err.textContent = ex.message || 'Import failed.';
      btn.disabled = false;
      btn.innerHTML = `Try again ${I.arrow}`;
    }
  });
}

initInstall();
setUpdateGuard(() => Boolean(E && (E.qf?.open || ['pending', 'saving', 'error'].includes(E.save))));
startUpdates();
route();
startServiceWorker({
  url: new URL('./sw.js', import.meta.url).href,
  scope: new URL('./', import.meta.url).href,
});

const FILES = ['./', './updates.js', './app.js', './config.js', './smartfill.js', './styles.css'];
const CHECK_INTERVAL = 60_000;

let baseline = null;
let updateReady = false;
let reloading = false;
let checking = null;
let retryTimer = 0;
let updateGuard = null;

export function setUpdateGuard(fn) {
  updateGuard = fn;
}

function validator(res) {
  const etag = res.headers.get('etag');
  if (etag) return etag;
  const modified = res.headers.get('last-modified');
  if (modified) return `${modified}|${res.headers.get('content-length') || ''}`;
  return '';
}

async function currentSignature() {
  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const entries = await Promise.all(FILES.map(async (file) => {
    const url = new URL(file, location.href);
    url.hash = '';
    url.searchParams.set('__overlap', nonce);
    const res = await fetch(url, { method: 'HEAD', cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HEAD ${file}: ${res.status}`);
    const value = validator(res);
    if (!value) throw new Error(`No cache validator for ${file}`);
    return `${file}:${value}`;
  }));
  return entries.join('|');
}

function blocked() {
  if (updateGuard && updateGuard()) return true;
  const el = document.activeElement;
  return Boolean(el && el.matches && el.matches('input, textarea, select'));
}

function maybeReload() {
  if (reloading || !updateReady) return;
  if (blocked()) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(maybeReload, 1000);
    return;
  }
  reloading = true;
  location.reload();
}

async function checkNow() {
  if (!navigator.onLine || checking) return checking;

  checking = (async () => {
    try {
      const signature = await currentSignature();
      if (baseline === null) baseline = signature;
      else if (signature !== baseline) {
        updateReady = true;
        maybeReload();
      }
    } catch {
      // Offline or server unavailable; retry on the next lifecycle event or interval.
    } finally {
      checking = null;
    }
  })();
  return checking;
}

export function startUpdates() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkNow();
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) checkNow();
  });
  window.addEventListener('online', checkNow);
  document.addEventListener('focusout', () => setTimeout(maybeReload, 100));
  setInterval(() => {
    if (document.visibilityState === 'visible') checkNow();
  }, CHECK_INTERVAL);

  checkNow();
}

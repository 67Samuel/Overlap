const FILES = ['./', './updates.js', './app.js', './config.js', './smartfill.js', './styles.css'];
const CHECK_INTERVAL = 60_000;

let baseline = null;
let updateReady = false;
let updateDismissed = false;
let reloading = false;
let reloadPending = false;
let checking = null;
let retryTimer = 0;
let updateGuard = null;
let banner = null;
let bannerText = null;
let refreshBtn = null;
let registration = null;
let waitingWorker = null;
let hadController = Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);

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

function ensureBanner() {
  if (banner) return;
  banner = document.createElement('div');
  banner.className = 'update-banner';
  banner.hidden = true;
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  banner.innerHTML = `<span class="update-banner-text">A new version is available.</span>
    <span class="update-banner-actions">
      <button class="btn primary sm" type="button" data-update-refresh>Refresh</button>
      <button class="btn ghost sm" type="button" data-update-later>Later</button>
    </span>`;
  document.body.appendChild(banner);
  bannerText = banner.querySelector('.update-banner-text');
  refreshBtn = banner.querySelector('[data-update-refresh]');
  refreshBtn.addEventListener('click', acceptUpdate);
  banner.querySelector('[data-update-later]').addEventListener('click', () => {
    updateDismissed = true;
    const hadFocus = banner.contains(document.activeElement);
    banner.hidden = true;
    if (hadFocus) document.querySelector('.brand')?.focus({ preventScroll: true });
  });
}

function offerUpdate() {
  if (updateDismissed) return;
  ensureBanner();
  bannerText.textContent = 'A new version is available.';
  refreshBtn.disabled = false;
  refreshBtn.textContent = 'Refresh';
  banner.hidden = false;
}

function reloadWhenSafe() {
  if (reloading) return;
  if (blocked()) {
    reloadPending = true;
    updateReady = true;
    ensureBanner();
    if (!updateDismissed) {
      bannerText.textContent = 'Finish your current edit, then refresh.';
      refreshBtn.disabled = false;
      refreshBtn.textContent = 'Refresh';
      banner.hidden = false;
    }
    return;
  }
  reloadPending = false;
  reloading = true;
  location.reload();
}

async function acceptUpdate() {
  if (blocked()) {
    if (bannerText) bannerText.textContent = 'Finish or save your current edit, then refresh.';
    return;
  }
  if (!updateReady) return;
  if (waitingWorker) {
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = 'Refreshing…';
    }
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
    setTimeout(() => { if (!reloading) reloadWhenSafe(); }, 4000);
    return;
  }
  reloading = true;
  location.reload();
}

function onControllerChange() {
  // The first install's clients.claim() should not reload the page.
  if (!hadController) {
    hadController = true;
    return;
  }
  reloadWhenSafe();
}

async function checkNow() {
  if (!navigator.onLine || checking) return checking;

  checking = (async () => {
    try {
      const signature = await currentSignature();
      if (baseline === null) baseline = signature;
      else if (signature !== baseline) {
        updateReady = true;
        offerUpdate();
      }
    } catch {
      // Offline or server unavailable; retry on the next lifecycle event or interval.
    } finally {
      checking = null;
    }
  })();
  return checking;
}

function retryPendingReload() {
  if (!reloadPending) return;
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => { if (reloadPending) reloadWhenSafe(); }, 100);
}

export function startUpdates() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      retryPendingReload();
      checkNow();
    }
  });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) checkNow();
  });
  window.addEventListener('online', checkNow);
  document.addEventListener('focusout', retryPendingReload);
  document.addEventListener('click', retryPendingReload, true);
  setInterval(() => {
    if (document.visibilityState === 'visible') checkNow();
  }, CHECK_INTERVAL);

  checkNow();
}

export function startServiceWorker({ url, scope }) {
  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  window.addEventListener('load', async () => {
    try {
      registration = await navigator.serviceWorker.register(url, { scope });
      const trackWorker = (worker) => {
        if (!worker) return;
        const check = () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) {
            waitingWorker = worker;
            updateReady = true;
            offerUpdate();
          }
        };
        worker.addEventListener('statechange', check);
        check();
      };
      registration.addEventListener('updatefound', () => trackWorker(registration.installing));
      if (registration.installing) trackWorker(registration.installing);
      if (registration.waiting) trackWorker(registration.waiting);
    } catch (err) {
      console.warn('Service worker registration failed:', err);
    }
  }, { once: true });

  const checkWorker = () => {
    if (document.visibilityState !== 'visible') return;
    registration?.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', checkWorker);
  window.addEventListener('online', checkWorker);
}

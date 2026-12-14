/* =========================================================
   Service Worker – Küchen-App
   ---------------------------------------------------------
   App-Dateien (index.html, styles.css, js/*.js)
               → Network-First (am Browser-Cache vorbei), damit Updates
                 sofort ankommen. Offline startet die zuletzt geladene Fassung.
   plan.json   → Network-First; der gespeicherte Stand nur ohne Netz.
   Bilder      → aus dem Cache, im Hintergrund aktualisiert.
   Sicherer Start: meldet die App „boot-ok“, wird der komplette Satz
                 App-Dateien als „letzte gute“ Fassung (kueche-good)
                 aufgehoben. Eine Seite mit ?safe=1 bekommt alle Dateien
                 aus diesem Satz – nie eine Mischung aus alt und neu.
   WICHTIG: neue Dateien der App hier in APP_FILES eintragen
   (der Test check_files prüft das).
   ========================================================= */

const VERSION = 'v29';
const CACHE = `kueche-${VERSION}`;
const GOOD_CACHE = 'kueche-good';   // zuletzt sauber gestartete App – überlebt Versionswechsel
const SCOPE = self.registration.scope;
const SCOPE_PATH = new URL(SCOPE).pathname;
const abs = (p) => new URL(p, SCOPE).href;

const APP_FILES = [
  './index.html',
  './styles.css',
  './js/ambient.js',
  './js/app.js',
  './js/calendar.js',
  './js/cook.js',
  './js/dialogs.js',
  './js/planner.js',
  './js/shopping.js',
  './js/state.js',
  './js/sync.js',
  './js/timers.js',
  './js/util.js',
  './js/views.js',
  './js/weather.js'
].map(abs);
const SHELL_URL = abs('./index.html');
const PLAN_URL = abs('./plan.json');      // Cache-Schlüssel ohne ?t=…
const PHOTO_URLS = ['./img/ruhemodus-winter.jpg', './img/icon-180.png', './img/rezepte-1.webp', './img/rezepte-2.webp', './img/rezepte-3.webp', './img/rezepte-4.webp'].map(abs);
const NET_TIMEOUT = 10000; // ms – danach gilt das Netz als „hängend“ (z. B. WLAN ohne Internet)

/* ---------- Installation: App & Plan einmal vorab speichern ---------- */
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all([...APP_FILES, PLAN_URL, ...PHOTO_URLS].map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res.ok) await cache.put(url, res);
      } catch { /* offline bei der Installation – wird später nachgeholt */ }
    }));
    await self.skipWaiting();
  })());
});

/* ---------- Aktivierung: alte Versionen aufräumen ---------- */
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('kueche-') && k !== CACHE && k !== GOOD_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

/* ---------- Routing ---------- */
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH)) return;

  if (url.pathname === `${SCOPE_PATH}plan.json`) {
    event.respondWith(planNetworkFirst(req));
    return;
  }
  if (req.mode === 'navigate') {
    const isShell = url.pathname === SCOPE_PATH || url.pathname === `${SCOPE_PATH}index.html`;
    if (/[?&]safe=1/.test(url.search)) { event.respondWith(fromGood(SHELL_URL, () => appNetworkFirst(req, isShell ? SHELL_URL : null))); return; }
    event.respondWith(appNetworkFirst(req, isShell ? SHELL_URL : null, true));
    return;
  }
  const key = abs('.' + url.pathname.slice(SCOPE_PATH.length - 1));
  if (APP_FILES.includes(key)) {
    event.respondWith((async () => {
      if (await isSafeClient(event.clientId)) return fromGood(key, () => appNetworkFirst(req, key));
      return appNetworkFirst(req, key);
    })());
    return;
  }
  if (url.pathname.startsWith(`${SCOPE_PATH}img/`)) {
    event.respondWith(imageCacheFirst(req));
  }
});

/* ---------- Hilfsfunktionen ---------- */
async function fetchWithTimeout(request, cacheMode) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), NET_TIMEOUT);
  try {
    return await fetch(request, { cache: cacheMode, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Kopie aus dem Cache; markOffline setzt X-Kueche-Offline, damit die App
// ehrlich „Offline – gespeicherter Plan“ anzeigt.
async function cachedCopy(key, markOffline) {
  const hit = await (await caches.open(CACHE)).match(key);
  if (!hit || !markOffline) return hit || null;
  const headers = new Headers(hit.headers);
  headers.set('X-Kueche-Offline', '1');
  return new Response(await hit.blob(), { status: hit.status, statusText: hit.statusText, headers });
}

async function isSafeClient(clientId) {
  if (!clientId) return false;
  const client = await self.clients.get(clientId);
  return !!client && /[?&]safe=1/.test(new URL(client.url).search);
}

/* ---------- plan.json: immer zuerst Netzwerk ---------- */
async function planNetworkFirst(req) {
  try {
    const res = await fetchWithTimeout(req, 'no-store');
    if (!res.ok) return res; // 404/500 unverändert durchreichen – die App entscheidet
    try {
      await res.clone().json();   // nur gültiges JSON als Offline-Fallback speichern
      await (await caches.open(CACHE)).put(PLAN_URL, res.clone());
    } catch { /* fehlerhafte plan.json nicht speichern */ }
    return res;
  } catch {
    const cached = await cachedCopy(PLAN_URL, true);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: 'offline' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'X-Kueche-Offline': '1' }
    });
  }
}

/* ---------- App-Dateien: zuerst Netzwerk, offline aus dem Cache ---------- */
async function appNetworkFirst(req, key, isNavigation) {
  try {
    const res = await fetchWithTimeout(req, 'no-cache');
    if (key && res.ok && res.type === 'basic') {
      try { await (await caches.open(CACHE)).put(key, res.clone()); } catch { /* Speicher voll – egal */ }
    }
    return res;
  } catch (err) {
    const cached = key ? await cachedCopy(key, false) : null;
    if (cached) return cached;
    if (!isNavigation) throw err;
    return new Response(
      '<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>Offline</title><body style="font-family:-apple-system,system-ui,sans-serif;background:#FAF8F5;color:#2A2622;text-align:center;padding-top:30vh;margin:0">' +
      '<h1>Keine Verbindung</h1><p>Die Küchen-App wurde auf diesem Gerät noch nicht gespeichert.<br>Bitte einmal mit WLAN öffnen.</p></body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

/* ---------- Bilder (Ruhemodus): aus dem Cache, im Hintergrund nachladen ---------- */
async function imageCacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  if (hit) { net.catch(() => { /* offline – Cache reicht */ }); return hit; }
  return net;
}

/* ---------- Sicherer Start ---------- */
self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'boot-ok') return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      const hits = await Promise.all(APP_FILES.map((u) => cache.match(u)));
      if (hits.some((h) => !h)) return;   // nur einen vollständigen Satz als „gut“ merken
      const good = await caches.open(GOOD_CACHE);
      await Promise.all(APP_FILES.map((u, i) => good.put(u, hits[i])));
    } catch { /* egal */ }
  })());
});
async function fromGood(key, fallback) {
  try {
    const hit = await (await caches.open(GOOD_CACHE)).match(key);
    if (hit) return hit;
  } catch { /* weiter mit Netz */ }
  return fallback();
}

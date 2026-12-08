/* =========================================================
   Service Worker – Küchen-App  (ES5-Syntax, nur Promise-Ketten)
   ---------------------------------------------------------
   plan.json   → Network-First, immer am Browser-Cache vorbei.
                 Der gespeicherte Stand wird NUR genutzt, wenn das
                 Netzwerk nicht erreichbar ist.
   index.html  → Network-First (mit Revalidierung), damit
                 App-Updates auf GitHub ebenfalls sofort ankommen.
                 Offline wird die zuletzt geladene Fassung gestartet.
   Sicherer Start: meldet die App „boot-ok“, wird diese Fassung als
                 „letzte gute“ (kueche-good) aufgehoben; ?safe=1 startet sie.
   Alles andere geht unverändert ans Netzwerk.
   Hinweis: Ältere Geräte wie das iPad 2 (iOS 9) kennen keine
   Service Worker – dort wird diese Datei einfach nie geladen.
   ========================================================= */

var VERSION = 'v4';
var GOOD_CACHE = 'kueche-good';   // zuletzt sauber gestartete App – überlebt Versionswechsel
var CACHE = 'kueche-' + VERSION;
var SCOPE = self.registration.scope;
var SHELL_URL = new URL('./index.html', SCOPE).href;
var PLAN_URL = new URL('./plan.json', SCOPE).href;   // Cache-Schlüssel ohne ?t=…
var PHOTO_URLS = [new URL('./img/ruhemodus-winter.jpg', SCOPE).href];  // Ruhemodus-Bilder
var SCOPE_PATH = new URL(SCOPE).pathname;
var NET_TIMEOUT = 10000; // ms – danach gilt das Netz als „hängend“ (z. B. WLAN ohne Internet)

/* ---------- Installation: App & Plan einmal vorab speichern ---------- */
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all([SHELL_URL, PLAN_URL].concat(PHOTO_URLS).map(function (url) {
        return fetch(url, { cache: 'no-store' }).then(function (res) {
          if (res.ok) { return cache.put(url, res); }
        }).catch(function () { /* offline bei der Installation – wird später nachgeholt */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

/* ---------- Aktivierung: alte Versionen aufräumen ---------- */
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('kueche-') === 0 && k !== CACHE && k !== GOOD_CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* ---------- Routing ---------- */
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') { return; }
  var url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf(SCOPE_PATH) !== 0) { return; }

  if (url.pathname === SCOPE_PATH + 'plan.json') {
    event.respondWith(planNetworkFirst(req));
    return;
  }
  if (req.mode === 'navigate') {
    if (/[?&]safe=1/.test(url.search)) { event.respondWith(goodShell(req, url)); return; }
    event.respondWith(shellNetworkFirst(req, url));
    return;
  }
  if (url.pathname.indexOf(SCOPE_PATH + 'img/') === 0) {
    event.respondWith(imageCacheFirst(req));
  }
});

/* ---------- Hilfsfunktionen ---------- */
function fetchWithTimeout(request, cacheMode) {
  var ctl = typeof AbortController === 'function' ? new AbortController() : null;
  var init = { cache: cacheMode };
  if (ctl) { init.signal = ctl.signal; }
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () {
      if (ctl) { ctl.abort(); }
      reject(new Error('Zeitüberschreitung'));
    }, NET_TIMEOUT);
    fetch(request, init).then(function (res) {
      clearTimeout(timer); resolve(res);
    }, function (err) {
      clearTimeout(timer); reject(err);
    });
  });
}

// Kopie aus dem Cache; markOffline setzt X-Kueche-Offline, damit die App
// ehrlich „Offline – gespeicherter Plan“ anzeigt.
function cachedCopy(key, markOffline) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(key);
  }).then(function (hit) {
    if (!hit) { return null; }
    if (!markOffline) { return hit; }
    var headers = new Headers(hit.headers);
    headers.set('X-Kueche-Offline', '1');
    return hit.blob().then(function (body) {
      return new Response(body, { status: hit.status, statusText: hit.statusText, headers: headers });
    });
  });
}

/* ---------- plan.json: immer zuerst Netzwerk ---------- */
function planNetworkFirst(req) {
  return fetchWithTimeout(req, 'no-store').then(function (res) {
    if (!res.ok) { return res; } // 404/500 unverändert durchreichen – die App entscheidet
    // Nur gültiges JSON als Offline-Fallback speichern
    var copy = res.clone();
    return res.clone().json().then(function () {
      return caches.open(CACHE).then(function (cache) { return cache.put(PLAN_URL, copy); });
    }).catch(function () { /* fehlerhafte plan.json nicht speichern */ }).then(function () { return res; });
  }).catch(function () {
    return cachedCopy(PLAN_URL, true).then(function (cached) {
      if (cached) { return cached; }
      return new Response(JSON.stringify({ error: 'offline' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'X-Kueche-Offline': '1' }
      });
    });
  });
}

/* ---------- index.html: zuerst Netzwerk, offline aus dem Cache ---------- */
function shellNetworkFirst(req, url) {
  var isShell = url.pathname === SCOPE_PATH || url.pathname === SCOPE_PATH + 'index.html';
  return fetchWithTimeout(req, 'no-cache').then(function (res) {
    if (isShell && res.ok && res.type === 'basic') {
      var copy = res.clone();
      return caches.open(CACHE).then(function (cache) { return cache.put(SHELL_URL, copy); })
        .catch(function () { /* Speicher voll – egal */ })
        .then(function () { return res; });
    }
    return res;
  }).catch(function () {
    var lookup = isShell ? cachedCopy(SHELL_URL, false) : Promise.resolve(null);
    return lookup.then(function (cached) {
      if (cached) { return cached; }
      return new Response(
        '<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Offline</title><body style="font-family:-apple-system,system-ui,sans-serif;background:#FAF8F5;color:#2A2622;text-align:center;padding-top:30vh;margin:0">' +
        '<h1>Keine Verbindung</h1><p>Die Küchen-App wurde auf diesem Gerät noch nicht gespeichert.<br>Bitte einmal mit WLAN öffnen.</p></body></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    });
  });
}

/* ---------- Bilder (Ruhemodus): aus dem Cache, im Hintergrund nachladen ---------- */
function imageCacheFirst(req) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res.ok) { cache.put(req, res.clone()); }
        return res;
      });
      if (hit) { net.catch(function () { /* offline – Cache reicht */ }); return hit; }
      return net;
    });
  });
}

/* ---------- Sicherer Start ---------- */
self.addEventListener('message', function (event) {
  if (!event.data || event.data.type !== 'boot-ok') { return; }
  event.waitUntil(caches.open(CACHE).then(function (cache) {
    return cache.match(SHELL_URL);
  }).then(function (hit) {
    if (!hit) { return null; }
    return caches.open(GOOD_CACHE).then(function (good) { return good.put(SHELL_URL, hit); });
  }).catch(function () { /* egal */ }));
});
function goodShell(req, url) {
  return caches.open(GOOD_CACHE).then(function (good) { return good.match(SHELL_URL); }).then(function (hit) {
    return hit || shellNetworkFirst(req, url);
  }, function () { return shellNetworkFirst(req, url); });
}

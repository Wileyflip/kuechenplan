/* Küchen-App · sync.js – Geräte-Sync über Supabase (Dreiwege-Abgleich), Familien-Schlüssel, Einstellungen */
import { $, LS, esc, fmtTime, getFamSet, hasOwn, ico, isArray, pad, setClass, store, storeHooks, toast } from './util.js';
import { getFavs, getMyRecipes, getPlans, household, http, migrateOverrides, rebuildRecipes, state } from './state.js';
import { bi, renderToday } from './views.js';
import { archiveSync, copyText, getStdState } from './shopping.js';
import { getTrash } from './planner.js';
import { closeTimerPanel, nativeBridge, nativePost, updateWakeUI } from './timers.js';
import { EV_COLORS, evCompare } from './calendar.js';
import { loadWeather, weatherFor, weatherLoc } from './weather.js';
import { renderAmbientSettings } from './ambient.js';
import { renderAll } from './app.js';

/* =========================================================
   Geräte-Sync über Supabase (optional)
   ---------------------------------------------------------
   • URL & Key werden nur im localStorage dieses Geräts gespeichert.
   • Abgeglichen werden: Kalender-Termine, Einkaufsliste, lokale Plan-Änderungen.
   • Zugriff nur über Datenbank-Funktionen (rpc/kueche_get, rpc/kueche_put …)
     mit dem geheimen Familien-Schlüssel; bis zum Umzug gilt die alte ID „familie“.
   • Dreiwege-Abgleich (Basis = letzter gemeinsamer Stand): Änderungen
     verschiedener Geräte an verschiedenen Einträgen gehen nicht verloren.
   • Ohne Netz bleibt alles lokal gespeichert und wird später nachgeholt.
   ========================================================= */
const LEGACY_FAM = 'familie';

const FAM_RX = /^[A-Za-z0-9_-]{24,64}$/;
// Supabase-Schlüssel (sb_…, eyJ…) sind keine Familien-Schlüssel – sonst landet ein Gerät allein in einer eigenen Zeile
function famOk(f) { return FAM_RX.test(f || '') && !/^(sb_|eyJ)/.test(f); }
export var sync = { busy: false, again: false, timer: null, status: 'off', msg: '', lastOk: +(store.get(LS.syncLast, 0) || 0), offArmed: false, offTimer: null };
function famOf(cfg) { return cfg && cfg.fam && famOk(cfg.fam) ? cfg.fam : LEGACY_FAM; }
export function syncRpc(cfg, fn, args, cb) {
  args = args || {};
  if (!hasOwn(args, 'p_fam') && fn !== 'kueche_claim') { args.p_fam = famOf(cfg); }
  syncRequest(cfg, 'POST', `/rest/v1/rpc/${fn}`, JSON.stringify(args), (err, status, text) => {
    let val = null;
    if (!err && status === 200) { try { val = JSON.parse(text); } catch (e) { cb('Antwort unlesbar', 500, text, null); return; } }
    cb(err, status, text, val);
  });
}
function syncErrCode(text) { try { return JSON.parse(text).message || ''; } catch (e) { return ''; } }

export function getSyncCfg() {
  const c = store.get(LS.sync, null);
  return (c && c.url && c.key) ? c : null;
}
function normSyncUrl(u) {
  u = String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '').replace(/\/+$/, '');
  if (/^https:\/\/[^\s\/]+$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u)) { return u; }
  return '';
}
function keyIsSecret(k) {
  if (/^sb_secret_/.test(k)) { return true; }
  if (/^eyJ/.test(k)) {
    try {
      let p = k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      while (p.length % 4) { p += '='; }
      return /"role"\s*:\s*"service_role"/.test(window.atob(p));
    } catch (e) { return false; }
  }
  return false;
}
export function deviceName() {
  const ua = navigator.userAgent || '';
  if (/iPad|Macintosh/.test(ua) && 'ontouchend' in document) { return 'iPad'; }
  if (/iPhone/.test(ua)) { return 'iPhone'; }
  if (/Android/.test(ua)) { return /Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet'; }
  return 'Browser';
}

/* ---------- Zustand ↔ flache Einträge (Basis für den Abgleich) ---------- */
export function syncCollect() {
  return { events: store.get(LS.events, []), shop: store.get(LS.shop, null), overrides: store.get(LS.overrides, null), plans: getPlans(), myRecipes: getMyRecipes(), shopStd: getStdState(), favs: getFavs(), cooked: store.get(LS.cooked, {}) || {}, trash: getTrash(), famSet: getFamSet() };
}
export function flattenSync(d) {
  const f = {};
  if (!d || typeof d !== 'object') { return f; }
  (isArray(d.events) ? d.events : []).forEach(e => { if (e && e.id) { f[`ev:${e.id}`] = JSON.stringify(e); } });
  const ov = d.overrides;
  if (ov && typeof ov === 'object') {
    if (ov.sig != null) { f['ov:sig'] = JSON.stringify(ov.sig); }
    const days = (ov.days && typeof ov.days === 'object') ? ov.days : {};
    Object.keys(days).forEach(dk => {
      const o = days[dk] || {};
      Object.keys(o).forEach(sl => { f[`ov:d:${dk}:${sl}`] = JSON.stringify(o[sl]); });
    });
  }
  const sh = d.shop;
  if (sh && typeof sh === 'object') {
    if (sh.sig != null) { f['sh:sig'] = JSON.stringify(sh.sig); }
    if (isArray(sh.days)) { f['sh:days'] = JSON.stringify(sh.days); }
    if (isArray(sh.dates)) { f['sh:dates'] = JSON.stringify(sh.dates); }
    ['checked', 'hidden', 'edits'].forEach(m => {
      const mm = (sh[m] && typeof sh[m] === 'object') ? sh[m] : {};
      Object.keys(mm).forEach(k => { f[`sh:${m}:${k}`] = JSON.stringify(mm[k]); });
    });
    (isArray(sh.custom) ? sh.custom : []).forEach(c => { if (c && c.id) { f[`sh:custom:${c.id}`] = JSON.stringify(c); } });
  }
  const pl = (d.plans && typeof d.plans === 'object') ? d.plans : {};
  Object.keys(pl).forEach(wk => {
    const w = pl[wk] || {};
    Object.keys(w).forEach(dk => {
      const o = w[dk] || {};
      Object.keys(o).forEach(sl => { f[`pl:${wk}:${dk}:${sl}`] = JSON.stringify(o[sl]); });
    });
  });
  const mr = (d.myRecipes && typeof d.myRecipes === 'object') ? d.myRecipes : {};
  Object.keys(mr).forEach(id => { if (mr[id]) { f[`rc:${id}`] = JSON.stringify(mr[id]); } });
  const sd = (d.shopStd && typeof d.shopStd === 'object') ? d.shopStd : {};
  ['add', 'del', 'cat'].forEach(m => {
    const mm = (sd[m] && typeof sd[m] === 'object') ? sd[m] : {};
    Object.keys(mm).forEach(k => { if (mm[k]) { f[`sd:${m}:${k}`] = JSON.stringify(mm[k]); } });
  });
  (isArray(d.favs) ? d.favs : []).forEach(id => { if (id) { f[`fv:${id}`] = 'true'; } });
  const ck = (d.cooked && typeof d.cooked === 'object') ? d.cooked : {};
  Object.keys(ck).forEach(id => { if (isArray(ck[id]) && ck[id].length) { f[`ck:${id}`] = JSON.stringify(ck[id]); } });
  const tr = (d.trash && typeof d.trash === 'object') ? d.trash : {};
  Object.keys(tr).forEach(k => { if (tr[k]) { f[`tr:${k}`] = JSON.stringify(tr[k]); } });
  const fs = (d.famSet && typeof d.famSet === 'object') ? d.famSet : {};
  Object.keys(fs).forEach(k => { if (fs[k] != null) { f[`st:${k}`] = JSON.stringify(fs[k]); } });
  return f;
}
export function unflattenSync(f) {
  const d = { events: [], overrides: { sig: null, days: {} }, shop: null, plans: {}, myRecipes: {}, shopStd: { add: {}, del: {}, cat: {} }, favs: [], cooked: {}, trash: {}, famSet: {} };
  const shop = { checked: {}, hidden: {}, edits: {}, custom: [] };
  let hasShop = false;
  Object.keys(f).sort().forEach(k => {
    let v;
    let m;
    try { v = JSON.parse(f[k]); } catch (e) { return; }
    if (k.indexOf('ev:') === 0) { d.events.push(v); }
    else if (k === 'ov:sig') { d.overrides.sig = v; }
    else if ((m = k.match(/^ov:d:([^:]+):(.+)$/))) { if (!d.overrides.days[m[1]]) { d.overrides.days[m[1]] = {}; } d.overrides.days[m[1]][m[2]] = v; }
    else if (k === 'sh:sig') { shop.sig = v; hasShop = true; }
    else if (k === 'sh:days') { shop.days = v; hasShop = true; }
    else if (k === 'sh:dates') { shop.dates = v; hasShop = true; }
    else if ((m = k.match(/^pl:([^:]+):([^:]+):(.+)$/))) { if (!d.plans[m[1]]) { d.plans[m[1]] = {}; } if (!d.plans[m[1]][m[2]]) { d.plans[m[1]][m[2]] = {}; } d.plans[m[1]][m[2]][m[3]] = v; }
    else if (k.indexOf('rc:') === 0) { d.myRecipes[k.slice(3)] = v; }
    else if ((m = k.match(/^sh:(checked|hidden|edits):(.*)$/))) { shop[m[1]][m[2]] = v; hasShop = true; }
    else if (k.indexOf('sh:custom:') === 0) { shop.custom.push(v); hasShop = true; }
    else if ((m = k.match(/^sd:(add|del|cat):(.*)$/))) { d.shopStd[m[1]][m[2]] = v; }
    else if (k.indexOf('fv:') === 0) { d.favs.push(k.slice(3)); }
    else if (k.indexOf('ck:') === 0) { d.cooked[k.slice(3)] = v; }
    else if (k.indexOf('tr:') === 0) { d.trash[k.slice(3)] = v; }
    else if (k.indexOf('st:') === 0) { d.famSet[k.slice(3)] = v; }
  });
  d.events.sort(evCompare);
  if (hasShop) { d.shop = shop; }
  return d;
}
function mergeSync(base, ours, theirs, oursWins) {
  const out = {};
  const keys = {};
  [base, ours, theirs].forEach(m => { Object.keys(m).forEach(k => { keys[k] = true; }); });
  Object.keys(keys).forEach(k => {
    const b = base[k];
    const o = ours[k];
    const t = theirs[k];
    let v;
    if (o === t) { v = o; }
    else if (o === b) { v = t; }        // nur das andere Gerät hat geändert
    else if (t === b) { v = o; }        // nur dieses Gerät hat geändert
    else {
      // Bei zwei Änderungen gewinnt die lokale Eingabe, beim ersten Abgleich der Familien-Stand.
      v = oursWins ? o : t;
      if (k.startsWith('rc:') && o && t) {
        // Eine gleichzeitige manuelle Rezeptbearbeitung hat Vorrang vor einem Import.
        const oursEdited = !!JSON.parse(o).edited;
        const theirsEdited = !!JSON.parse(t).edited;
        if (oursEdited !== theirsEdited) { v = oursEdited ? o : t; }
      }
    }
    if (v !== undefined) { out[k] = v; }
  });
  return out;
}
function sameSync(a, b) {
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) { return false; }
  for (let i = 0; i < ka.length; i++) { if (a[ka[i]] !== b[ka[i]]) { return false; } }
  return true;
}
export function applySync(flat) {
  const d = unflattenSync(flat);
  storeHooks.applying = true;
  try {
    store.set(LS.events, d.events);
    store.set(LS.overrides, d.overrides);
    if (d.shop) { store.set(LS.shop, d.shop); } else { store.remove(LS.shop); }
    store.set(LS.plans, d.plans);
    store.set(LS.myRecipes, d.myRecipes);
    store.set(LS.shopStd, d.shopStd);
    store.set(LS.favs, d.favs);
    store.set(LS.cooked, d.cooked);
    store.set(LS.trash, d.trash);
    store.set(LS.famSet, d.famSet);
  } finally { storeHooks.applying = false; }
  const wl = weatherLoc();
  if (wl && `${wl.lat},${wl.lon}` !== weatherFor) { loadWeather(); }
  rebuildRecipes();
  if (state.plan) { migrateOverrides(state.plan); }
  renderAll();
}

/* ---------- Netz ---------- */
async function syncRequest(cfg, method, path, body, cb) {
  try { new URL(cfg.url + path); } catch (e) { cb('Ungültige Supabase-Adresse', 0, ''); return; }
  const headers = { apikey: cfg.key };
  // Klassische anon-Keys (JWT) zusätzlich als Bearer; neue sb_publishable_-Keys nur im apikey-Header
  if (/^eyJ/.test(cfg.key)) { headers.Authorization = `Bearer ${cfg.key}`; }
  if (body != null) {
    headers['Content-Type'] = 'application/json';
    if (!path.includes('/rpc/')) { headers.Prefer = 'return=minimal'; }
  }
  const res = await http(cfg.url + path, { method, headers, body: body == null ? undefined : body });
  cb(res.status ? null : 'offline', res.status, res.text);
}
// Promise-Variante: { err, status, text, val }
function rpc(cfg, fn, args) {
  return new Promise((resolve) => syncRpc(cfg, fn, args, (err, status, text, val) => resolve({ err, status, text, val })));
}
export function syncErrorText(err, status, text) {
  if (!status) { return ''; }
  if (status === 401 || status === 403) { return `Zugriff verweigert (${status}) – API Key prüfen.`; }
  const msg = syncErrCode(text);
  if (status === 404) { return 'Die Datenbank-Funktionen fehlen (404) – bitte Claude Bescheid geben.'; }
  if (msg === 'ungueltiger_schluessel') { return 'Der Familien-Schlüssel ist ungültig.'; }
  return `Fehler ${status}${msg ? `: ${msg}` : ''}`;
}

storeHooks.changed = () => scheduleSync();
export function scheduleSync() {
  if (!getSyncCfg()) { return; }
  clearTimeout(sync.timer);
  sync.timer = setTimeout(syncNow, 800);
}
export function syncNow() {
  const cfg = getSyncCfg();
  if (!cfg) { setSyncStatus('off'); return; }
  if (sync.busy) { sync.again = true; return; }
  sync.busy = true; setSyncStatus('busy');

  function fail(err, status, text) {
    sync.busy = false;
    if (!status) { setSyncStatus('offline'); }
    else if (syncErrCode(text) === 'familie_umgezogen') { setSyncStatus('needkey'); }
    else { setSyncStatus('error', syncErrorText(err, status, text)); }
    if (sync.again) { sync.again = false; }   // lokale Änderungen bleiben gespeichert und gehen beim nächsten Abgleich mit
  }
  function done(base) {
    store.set(LS.syncBase, base);
    sync.busy = false; sync.lastOk = Date.now(); store.set(LS.syncLast, sync.lastOk);
    const first = sync.status !== 'ok';
    setSyncStatus('ok');
    if (first && sync.toastOnConnect) { sync.toastOnConnect = false; toast('Geräte-Sync verbunden ✓'); }
    if (sync.again) { sync.again = false; setTimeout(syncNow, 300); }
    archiveSync(cfg);
  }

  (async () => {
    try {
      const got = await rpc(cfg, 'kueche_get', null);
      if (got.err || got.status !== 200) { fail(got.err, got.status, got.text); return; }
      const res = got.val;
      const rowMissing = !res || !res.data || typeof res.data !== 'object';
      const remote = rowMissing ? null : res.data;
      const storedBase = store.get(LS.syncBase, null);
      const ours = flattenSync(syncCollect());
      const theirs = flattenSync(remote);
      const merged = mergeSync(storedBase || {}, ours, theirs, !!storedBase);

      if (!sameSync(merged, ours)) { applySync(merged); }
      if (!rowMissing && sameSync(merged, theirs)) { done(merged); return; }

      const payload = unflattenSync(merged);
      payload.v = 1; payload.updatedAt = new Date().toISOString(); payload.device = deviceName();
      const put = await rpc(cfg, 'kueche_put', { p_data: payload });
      if (put.err || put.status !== 200) { fail(put.err, put.status, put.text); return; }
      done(merged);
    } catch (e) {
      // unerwarteter Fehler: Abgleich nicht „hängen“ lassen – lokale Daten bleiben unverändert gespeichert
      console.error(e);
      fail('Interner Fehler', 500, '');
    }
  })();
}

/* ---------- Status & Einstellungen ---------- */
export function setSyncStatus(st, msg) {
  if (st !== 'busy') { sync.status = st; sync.msg = msg || ''; }
  const dot = $('#syncDot');
  if (dot) {
    const s = st === 'busy' ? sync.status : st;
    dot.className = `status-dot${s === 'ok' ? ' ok' : (s === 'offline' || s === 'error' || s === 'needkey') ? ' off' : ''}`;
    dot.hidden = s === 'off';
  }
  const b = $('#syncBtn');
  if (b) { setClass(b, 'spinning', st === 'busy'); b.title = `Geräte-Sync – ${syncStatusText()}`; }
  renderSyncStatus(st === 'busy');
  renderSyncBanner();
}

/* Deutlicher Hinweis, wenn dieses Gerät nicht mit der Familie abgleicht (statt nur des Punkts am Zahnrad) */
export function renderSyncBanner() {
  const el = $('#syncBanner');
  if (!el) { return; }
  const s = sync.status, hours = sync.lastOk ? (Date.now() - sync.lastOk) / 36e5 : Infinity;
  let text = '', fix = true;
  if (s === 'off') { text = 'Dieses Gerät ist nicht mit eurer Familie verbunden – Termine und Pläne bleiben nur hier.'; }
  else if (s === 'needkey') { text = 'Dieses Gerät braucht noch euren Familien-Schlüssel – bis dahin kommen Änderungen nicht bei den anderen an.'; }
  else if (s === 'error') { text = `Abgleich mit der Familie klappt gerade nicht${sync.msg ? `: ${sync.msg}` : '.'}`; }
  else if (s === 'offline' && hours > 6) { text = `Seit ${hours === Infinity ? 'längerem' : `${Math.floor(hours)} Stunden`} kein Abgleich – keine Internetverbindung. Änderungen werden nachgeholt.`; fix = false; }
  const snoozed = (store.get(LS.syncHint, 0) || 0) > Date.now();
  const show = !!text && !snoozed;
  el.hidden = !show;
  if (show) {
    el.innerHTML = `<span class="sb-ic">${ico('refresh')}</span><span class="sb-text">${esc(text)}</span>` +
      (fix ? `<button class="btn small primary" data-action="sync-open">${bi('', 'Jetzt verbinden')}</button>` : '') +
      '<button class="btn small soft" data-action="sync-hint-later">Später</button>';
  }
}
export function snoozeSyncBanner() { store.set(LS.syncHint, Date.now() + 3 * 864e5); renderSyncBanner(); }
function syncStatusText(busy) {
  if (busy) { return 'Gleiche ab …'; }
  if (sync.status === 'off') { return 'Nicht eingerichtet – die App speichert alles nur auf diesem Gerät.'; }
  if (sync.status === 'ok') { return `Verbunden ✓ · zuletzt abgeglichen um ${fmtTime(sync.lastOk)}:${pad(new Date(sync.lastOk).getSeconds())} Uhr`; }
  if (sync.status === 'needkey') { return 'Eure Familie nutzt jetzt einen geheimen Familien-Schlüssel. Öffne den Einrichtungs-Link von einem eingerichteten Gerät oder füge ihn unten ein – die Daten auf diesem Gerät bleiben erhalten.'; }
  const stale = sync.lastOk && Date.now() - sync.lastOk > 2 * 864e5
    ? ` Seit ${Math.floor((Date.now() - sync.lastOk) / 864e5)} Tagen kein Abgleich. Kostenlose Supabase-Projekte werden nach einer Woche ohne Zugriffe pausiert – dann im Supabase-Dashboard „Resume project“ wählen.` : '';
  if (sync.status === 'offline') { return `Keine Verbindung – Änderungen bleiben auf diesem Gerät gespeichert und werden automatisch nachgeholt.${stale}`; }
  if (sync.status === 'error') { return (sync.msg || 'Fehler beim Abgleich.') + stale; }
  return 'Verbinde …';
}
function renderSyncStatus(busy) {
  const el = $('#syStatus');
  if (!el) { return; }
  el.className = `sync-status s-${busy ? 'busy' : sync.status}`;
  el.textContent = syncStatusText(busy);
  renderFamBox();
}

/* ---------- Familien-Einstellungen: Wetter-Ort, eigene Gedanken ---------- */
let wxFound = [];
export function setFamSet(k, v) { const f = getFamSet(); if (v == null) { delete f[k]; } else { f[k] = v; } store.set(LS.famSet, f); }
export function renderFamSettings() {
  const f = getFamSet();
  const loc = weatherLoc();
  $('#wxNote').innerHTML = (loc ? `Aktuell: <b>${esc(loc.name || (`${loc.lat}, ${loc.lon}`))}</b>` : 'Kein Ort eingestellt – das Wetter bleibt ausgeblendet.') +
    (f.weather ? ' · <button class="link-btn" data-action="wx-reset">Standard aus plan.json</button>' : '');
  $('#wxResults').innerHTML = '';
  const qi = $('#qInput');if (document.activeElement !== qi) { qi.value = (f.quotes || []).join('\n'); }
  const cp = $('#calPeople');
  if (!cp.contains(document.activeElement)) {
    const names = f.calendarPeople || {};
    cp.innerHTML = EV_COLORS.filter(c => c.key).map(c => `<label class="cp-row"><i class="sw-dot ${c.cls}"></i><input type="text" data-color="${c.key}" value="${esc(names[c.key] || '')}" placeholder="${esc(c.label)}" autocomplete="off"></label>`).join('');
  }
  const hh = household(), sel = $('#hhPortions');
  sel.innerHTML = '<option value="">wie in plan.json</option>' + [1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">${n} ${n === 1 ? 'Portion' : 'Portionen'}</option>`).join('');
  sel.value = f.household ? String(f.household.portions) : '';
  const hl = $('#hhLabel'); if (document.activeElement !== hl) { hl.value = f.household ? (f.household.label || '') : ''; hl.placeholder = (hh && hh.label) || 'z. B. 2 Erwachsene + Kleinkind'; }
  $('#hhNote').textContent = `${hh ? `Aktuell: ${hh.portions} Portionen${hh.label ? ` · ${hh.label}` : ''}${f.household ? '' : ' (aus plan.json)'}. ` : ''}Rezepte für weniger Portionen werden hochgerechnet und aufgerundet – Reste sind eingeplant.`;
}
export async function wxSearch() {
  const q = $('#wxInput').value.trim();
  if (q.length < 2) { toast('Bitte einen Ort eingeben.'); return; }
  $('#wxResults').innerHTML = '<p class="muted">Suche …</p>';
  const res = await http(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=de&format=json&name=${encodeURIComponent(q)}`);
  let r = [];
  try { r = (JSON.parse(res.text).results || []); } catch (e) { r = []; }
  wxFound = r.filter(x => typeof x.latitude === 'number');
  $('#wxResults').innerHTML = res.status !== 200 ? '<p class="muted">Keine Verbindung.</p>' : wxFound.length
    ? wxFound.map((x, i) => `<button class="chip" data-action="wx-pick" data-i="${i}">${bi('', esc(x.name + (x.admin1 ? `, ${x.admin1}` : '') + (x.country_code ? ` (${x.country_code})` : '')))}</button>`).join('')
    : '<p class="muted">Nichts gefunden.</p>';
}
export function wxPick(i) {
  const x = wxFound[i]; if (!x) { return; }
  setFamSet('weather', { name: x.name, lat: Math.round(x.latitude * 100) / 100, lon: Math.round(x.longitude * 100) / 100 });
  $('#wxInput').value = '';
  renderFamSettings(); loadWeather();
  toast(`Wetter für ${x.name} ✓`);
}
export function savePeople() {
  const out = {};
  for (const inp of document.querySelectorAll('#calPeople input')) { const v = inp.value.trim().slice(0, 30); if (v) { out[inp.dataset.color] = v; } }
  setFamSet('calendarPeople', Object.keys(out).length ? out : null);
  renderAll(); toast('Namen gespeichert ✓');
}
export function saveHousehold() {
  const n = Number($('#hhPortions').value) || 0;
  const label = $('#hhLabel').value.trim().slice(0, 60);
  setFamSet('household', n ? { portions: n, label } : null);
  rebuildRecipes(); renderAll(); renderFamSettings();
  toast(n ? `Haushalt: ${n} Portionen${label ? ` (${label})` : ''} ✓` : 'Haushalt wie in plan.json');
}
export function saveQuotes() {
  const lines = $('#qInput').value.split(/\n+/).map(l => l.trim()).filter(Boolean).slice(0, 100);
  setFamSet('quotes', lines.length ? lines : null);
  state.quoteOffset = 0; renderToday();
  toast(lines.length ? `${lines.length} eigene Gedanken gespeichert ✓` : 'Eigene Gedanken entfernt');
}

/* ---------- Familien-Schlüssel & Einrichtungs-Link ---------- */
function newFamKey() {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  let i;
  let arr = null;
  try { arr = new Uint8Array(32); (window.crypto || window.msCrypto).getRandomValues(arr); } catch (e) { arr = null; }
  for (i = 0; i < 32; i++) { out += abc.charAt((arr ? arr[i] : Math.floor(Math.random() * 256)) % abc.length); }
  return out;
}
function b64urlEncode(str) { return window.btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64urlDecode(str) { str = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) { str += '='; } return window.atob(str); }
function setupLink() {
  const c = getSyncCfg();
  if (!c || !c.fam) { return ''; }
  return `${location.href.split('#')[0].split('?')[0]}#setup=${b64urlEncode(JSON.stringify({ u: c.url, k: c.key, f: c.fam }))}`;
}
function parseSetup(text) {
  const t = String(text || '').trim();
  const m = t.match(/#setup=([A-Za-z0-9_-]+)/);
  let o = null;
  if (m) {
    try { o = JSON.parse(b64urlDecode(m[1])); } catch (e) { return null; }
    const url = normSyncUrl(o.u);
    const key = String(o.k || '').replace(/\s+/g, '');
    if (!url || !key || keyIsSecret(key) || !famOk(o.f)) { return null; }
    return { url, key, fam: o.f };
  }
  if (famOk(t)) { return { fam: t }; }
  return null;
}
function applySetup(o, quiet) {
  const old = getSyncCfg() || store.get(LS.sync, null) || {};
  const cfg = { url: o.url || old.url, key: o.key || old.key, fam: o.fam };
  if (!cfg.url || !cfg.key) { toast('Bitte den kompletten Einrichtungs-Link verwenden – auf diesem Gerät fehlen noch Supabase-Adresse und Schlüssel.', 6000); return false; }
  // gleiches Projekt und vorher die alte Familien-ID: der gemeinsame Stand bleibt die Basis
  if (old.url !== cfg.url || (old.fam && old.fam !== cfg.fam)) { store.remove(LS.syncBase); }
  store.set(LS.sync, cfg);
  sync.status = 'connecting'; sync.toastOnConnect = !quiet;
  if (!quiet) { toast('Familien-Schlüssel übernommen – gleiche ab …'); }
  syncNow();
  return true;
}
export function handleSetupHash() {
  if (!/^#setup=/.test(location.hash || '')) { return; }
  const o = parseSetup(location.hash);
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
  if (!o) { toast('Der Einrichtungs-Link ist ungültig oder unvollständig.', 6000); return; }
  applySetup(o, true);
  toast('Dieses Gerät ist jetzt mit eurer Familie verbunden ✓', 5000);
}
export function createFamKey() {
  const cfg = getSyncCfg();
  if (!cfg) { return; }
  if (!sync.famArmed) {
    sync.famArmed = true; renderFamBox();
    clearTimeout(sync.famTimer); sync.famTimer = setTimeout(() => { sync.famArmed = false; renderFamBox(); }, 5000);
    return;
  }
  sync.famArmed = false; clearTimeout(sync.famTimer);
  const key = newFamKey();
  toast('Lege Familien-Schlüssel an …');
  syncRpc(cfg, 'kueche_claim', { p_new: key }, (err, status, text, val) => {
    if (err || status !== 200 || val !== true) {
      if (syncErrCode(text) === 'familie_umgezogen') { setSyncStatus('needkey'); toast('Ein anderes Gerät hat schon einen Familien-Schlüssel angelegt – bitte dessen Einrichtungs-Link öffnen.', 7000); }
      else { toast(status ? syncErrorText(err, status, text) : 'Keine Verbindung – bitte später nochmal.', 6000); }
      renderFamBox(); return;
    }
    cfg.fam = key; store.set(LS.sync, cfg);
    toast('Familien-Schlüssel angelegt ✓ Jetzt den Einrichtungs-Link an die anderen Geräte schicken.', 7000);
    renderFamBox(); syncNow();
  });
}
export function shareSetup() {
  const link = setupLink();
  if (!link) { return; }
  if (nativeBridge) { nativePost({ type: 'share', text: link }); return; }
  if (navigator.share) {
    try { navigator.share({ title: 'Küchenplan einrichten', text: 'Einrichtungs-Link für unseren Küchenplan (nur in der Familie teilen):', url: link }); return; } catch (e) { /* weiter mit Kopieren */ }
  }
  copyText(link, 'Einrichtungs-Link kopiert ✓', 'Einrichtungs-Link');
}
export function showSetupQr() {
  const link = setupLink();
  const box = $('#famQr');
  if (!link || !box) { return; }
  function draw() {
    try {
      const qr = window.qrcode(0, 'M'); qr.addData(link); qr.make();
      box.innerHTML = `${qr.createSvgTag(4, 8)}<p class="muted">Mit der Kamera des anderen Geräts scannen.</p>`;
    } catch (e) { box.innerHTML = '<p class="muted">QR-Code ging nicht – bitte den Link teilen.</p>'; }
  }
  if (window.qrcode) { draw(); return; }
  box.innerHTML = '<p class="muted">QR-Code wird geladen …</p>';
  const sc = document.createElement('script');
  sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  sc.onload = draw;
  sc.onerror = () => { box.innerHTML = '<p class="muted">QR-Code braucht Internet – bitte den Link teilen.</p>'; };
  document.head.appendChild(sc);
}
// „Einfügen“: Einrichtungs-Link aus der Zwischenablage holen (iOS fragt kurz nach) und gleich verbinden
export function pasteFamInput() {
  const inp = $('#famInput');
  function fallback() { if (inp) { inp.focus(); } toast('Bitte ins Feld tippen, lange drücken und „Einfügen“ wählen – dann „Verbinden“.', 6000); }
  if (!navigator.clipboard || !navigator.clipboard.readText) { fallback(); return; }
  navigator.clipboard.readText().then(t => {
    const v = String(t || '').trim();
    if (!v) { fallback(); return; }
    if (inp) { inp.value = v; }
    applyFamInput();
  }, fallback);
}
export function applyFamInput() {
  const o = parseSetup($('#famInput') ? $('#famInput').value : '');
  if (!o) {
    const v = $('#famInput') ? $('#famInput').value.trim() : '';
    toast(/^(sb_|eyJ)/.test(v) ? 'Das ist der Supabase-Schlüssel, nicht der Familien-Schlüssel. Bitte den Einrichtungs-Link von einem verbundenen Gerät einfügen.' : 'Bitte den Einrichtungs-Link oder den Familien-Schlüssel einfügen.', 7000);
    return;
  }
  applySetup(o);
}
function renderFamBox() {
  const el = $('#famBox');
  if (!el) { return; }
  const cfg = getSyncCfg();
  const keep = $('#famInput') ? $('#famInput').value : '';
  if (!cfg) {
    // Neues Gerät: alles über den Einrichtungs-Link – Supabase-Daten muss niemand abtippen
    el.hidden = false;
    el.innerHTML = `<b>Mit eurer Familie verbinden</b><p class="muted">Auf einem verbundenen Gerät unter Einstellungen „Einrichtungs-Link teilen“ → Kopieren. Dann hier auf „Einfügen“ tippen – fertig. Supabase-Adresse und Schlüssel stecken im Link.</p><div class="fam-row"><input id="famInput" type="text" class="mono" placeholder="https://…#setup=…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn primary" data-action="fam-paste">${bi('copy', 'Einfügen')}</button></div><div class="btn-row"><button class="btn soft" data-action="fam-apply">${bi('check', 'Verbinden')}</button></div>`;
    if (keep && $('#famInput')) { $('#famInput').value = keep; }
    return;
  }
  el.hidden = false;
  const qr = $('#famQr') ? $('#famQr').innerHTML : '';
  let html;
  if (sync.status === 'needkey') {
    html = `<b>Familien-Schlüssel eintragen</b><p class="muted">Einrichtungs-Link (oder nur den Schlüssel) von einem eingerichteten Gerät hier einfügen.</p><div class="fam-row"><input id="famInput" type="text" class="mono" placeholder="https://…#setup=… oder Schlüssel" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn primary" data-action="fam-apply">${bi('check', 'Übernehmen')}</button></div>`;
  } else if (cfg.fam) {
    html = `<b>${ico('check')} Familien-Schlüssel aktiv</b><p class="muted">Nur Geräte mit diesem Schlüssel sehen eure Daten. Neues Gerät verbinden: Link schicken oder QR-Code scannen. Der Link enthält alle Zugangsdaten – nur in der Familie teilen.</p><div class="btn-row"><button class="btn soft" data-action="fam-share">${bi('share', 'Einrichtungs-Link teilen')}</button><button class="btn soft" data-action="fam-qr">${bi('expand', 'QR-Code zeigen')}</button></div><div class="fam-qr" id="famQr"></div>`;
  } else {
    html = `<b>Familien-Schlüssel</b><p class="muted">Noch nicht eingerichtet. Mit einem geheimen Schlüssel kann nur eure Familie auf die Daten zugreifen. Danach öffnet jedes andere Gerät einmal den Einrichtungs-Link.</p><div class="btn-row"><button class="btn ${sync.famArmed ? 'primary confirm' : 'soft'}" data-action="fam-create">${bi('star', sync.famArmed ? 'Jetzt anlegen – sicher?' : 'Familien-Schlüssel anlegen')}</button></div>`;
  }
  el.innerHTML = html;
  if (keep && $('#famInput')) { $('#famInput').value = keep; }
  if (qr && $('#famQr')) { $('#famQr').innerHTML = qr; }
}
export function openSyncSettings() {
  const c = store.get(LS.sync, null) || {};
  closeTimerPanel();
  $('#syUrl').value = c.url || '';
  $('#syKey').value = c.key || '';
  disarmSyncOff();
  $('#syOffWrap').style.display = getSyncCfg() ? '' : 'none';
  renderSyncStatus(sync.busy);
  renderAmbientSettings();
  updateWakeUI();
  renderFamSettings();
  $('#syncModal').hidden = false;
}
export function closeSyncSettings() {
  $('#syncModal').hidden = true;
  disarmSyncOff();
  try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ }
}
export function saveSyncSettings() {
  const url = normSyncUrl($('#syUrl').value);
  const key = $('#syKey').value.replace(/\s+/g, '');
  if (!url) { toast('Bitte die Supabase URL im Format https://xxxx.supabase.co eingeben.', 5000); return; }
  if (!key) { toast('Bitte den API Key eingeben.'); return; }
  if (keyIsSecret(key)) { toast('Das ist ein geheimer Key! Bitte nur den öffentlichen anon- bzw. publishable-Key verwenden.', 7000); return; }
  const old = getSyncCfg();
  if (!old || old.url !== url) { store.remove(LS.syncBase); }  // neues Projekt: Familien-Stand gewinnt beim ersten Abgleich
  store.set(LS.sync, { url, key, fam: old && old.url === url ? old.fam : undefined });
  $('#syUrl').value = url;
  $('#syOffWrap').style.display = '';
  sync.status = 'connecting'; sync.toastOnConnect = true;
  syncNow();
}
export function disarmSyncOff() {
  sync.offArmed = false; clearTimeout(sync.offTimer);
  const b = $('#syOffBtn'); if (b) { b.className = 'btn danger'; b.innerHTML = bi('x', 'Sync entfernen'); }
}
export function removeSync() {
  if (!sync.offArmed) {
    sync.offArmed = true;
    const b = $('#syOffBtn'); b.className = 'btn danger confirm'; b.innerHTML = bi('x', 'Wirklich entfernen?');
    clearTimeout(sync.offTimer); sync.offTimer = setTimeout(disarmSyncOff, 4000);
    return;
  }
  store.remove(LS.sync); store.remove(LS.syncBase);
  disarmSyncOff();
  $('#syUrl').value = ''; $('#syKey').value = '';
  $('#syOffWrap').style.display = 'none';
  setSyncStatus('off');
  toast('Sync entfernt – die Daten bleiben auf diesem Gerät erhalten.');
}

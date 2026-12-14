/* Küchen-App · state.js – Zentraler Zustand, plan.json laden, Wochen & Pläne, Favoriten */
import { $$, DAYS, LS, getFamSet, SLOTS, fmtShort, hasOwn, hash, isArray, isoWeek, isoWeekYear, mondayOf, mondayOfThisWeek, norm, pad, parseISO, setClass, slug, store, toast, todayISO, todayIndex } from './util.js';
import { renderBook } from './views.js';
import { parseStdSections } from './shopping.js';
import { loadWeather, weatherFor, weatherLoc } from './weather.js';
import { syncNow } from './sync.js';
import { renderAll, updateStatusUI } from './app.js';

/* =========================================================
   Zustand & Daten
   ========================================================= */
export var state = {
  plan: null, source: 'none', fetchedAt: null, sig: '', loading: false, loadError: null, lastAttempt: 0,
  archive: {}, recipes: {}, currentIds: {},
  view: 'today', dayIndex: todayIndex(), today: todayISO(),
  filter: 'all', query: '', cookId: null, exportArchive: true,
  quoteOffset: 0, weather: null, weekOffset: 0, myIds: {},
  cal: { mode: 'week', anchor: todayISO(), selected: todayISO() }
};
export function recipeList() { return Object.values(state.recipes); }
export function recipeCount() { return Object.keys(state.recipes).length; }
export function archivedCount() {
  let n = 0;
  Object.keys(state.recipes).forEach(id => { if (!state.currentIds[id]) { n++; } });
  return n;
}

export function normIngredient(x) {
  let m;
  let a;
  if (typeof x === 'string') {
    m = x.trim().match(/^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|l|EL|TL|Prise|Prisen|Stück|Scheiben?|Dosen?|Bund|Becher|Pck\.?)?\s+(.+)$/i);
    if (m) { return { amount: parseFloat(m[1].replace(',', '.')), unit: m[2] || '', name: m[3], note: '', shop: true, aisle: '' }; }
    return { amount: null, unit: '', name: x.trim(), note: '', shop: true, aisle: '' };
  }
  if (!x || typeof x !== 'object') { return { amount: null, unit: '', name: String(x == null ? '' : x), note: '', shop: true, aisle: '' }; }
  a = (x.amount === '' || x.amount == null) ? null : Number(String(x.amount).replace(',', '.'));
  return {
    amount: (a !== null && isFinite(a)) ? a : null,
    unit: x.unit || '', name: x.name || '', note: x.note || '',
    shop: x.shop !== false, aisle: x.aisle || ''
  };
}
export function normalizeRecipe(r) {
  if (!r || typeof r !== 'object' || !r.title) { return null; }
  let cat = norm(r.category);
  const out = {};
  let k;
  if (/^(lunch|mittag|schnell)/.test(cat)) { cat = 'mittag'; }
  else if (/^(dinner|abend)/.test(cat)) { cat = 'abend'; }
  else { cat = cat || 'sonstiges'; }
  for (k in r) { if (hasOwn(r, k)) { out[k] = r[k]; } }
  out.id = String(r.id || slug(r.title));
  out.title = String(r.title);
  out.category = cat;
  out.prepTime = Number(r.prepTime) || 0;
  out.servings = Number(String(r.servings == null ? '' : r.servings).replace(',', '.')) || 0;
  out.ingredients = (isArray(r.ingredients) ? r.ingredients : []).map(normIngredient);
  out.steps = (isArray(r.steps) ? r.steps : []).map(s => typeof s === 'string' ? s : ((s && s.text) || '')).filter(Boolean);
  return out;
}
export function normalizeWeek(wp, partial = false) {
  const out = {};
  wp = wp || {};
  DAYS.forEach(d => {
    const e = wp[d.key] || wp[d.de] || wp[d.long] || {};
    const day = out[d.key] = {};
    for (const [slot, label] of SLOTS) {
      const alias = label.toLowerCase();
      // Beim Einfügen einer Teilwoche lässt nur ein ausdrückliches null das Feld leer.
      if (partial && !hasOwn(e, slot) && !hasOwn(e, alias)) { continue; }
      day[slot] = e[slot] ?? e[alias] ?? null;
    }
  });
  return out;
}
function normalizePlan(raw) {
  if (!raw || typeof raw !== 'object' || isArray(raw)) { throw new Error('Ungültiges Format'); }
  const recipes = (isArray(raw.recipes) ? raw.recipes : []).map(normalizeRecipe).filter(Boolean);
  const weeks = {};
  let weekPlan = null;
  let legacyKey = null;
  if (raw.weeks && typeof raw.weeks === 'object') {
    Object.keys(raw.weeks).forEach(k => { if (/^\d{4}-W\d{1,2}$/.test(k)) { weeks[k.replace(/W(\d)$/, 'W0$1')] = normalizeWeek(raw.weeks[k]); } });
  }
  if (raw.weekPlan) {
    // altes Format: eine Woche – gilt für die Woche von „updated“ (sonst die aktuelle)
    weekPlan = normalizeWeek(raw.weekPlan);
    legacyKey = raw.updated ? weekKeyOf(parseISO(raw.updated)) : currentWeekKey();
    if (!weeks[legacyKey]) { weeks[legacyKey] = weekPlan; }
  }
  return { updated: raw.updated || null, weeks, weekPlan, legacyKey, recipes, shopStandard: parseStdSections(raw.shopStandard), content: normalizeContent(raw.content) };
}
function normalizeContent(c) {
  c = (c && typeof c === 'object') ? c : {};
  const out = {};
  out.quotes = isArray(c.quotes) ? c.quotes.filter(q => typeof q === 'string' && q) : [];
  if (c.weather && typeof c.weather.lat === 'number' && typeof c.weather.lon === 'number') { out.weather = { name: String(c.weather.name || ''), lat: c.weather.lat, lon: c.weather.lon }; }
  out.ambientPhotos = isArray(c.ambientPhotos) ? c.ambientPhotos.filter(x => x && x.src) : [];
  out.shopRules = (c.shopRules && typeof c.shopRules === 'object') ? c.shopRules : {};
  // Kalenderfarben → Personen (optional; Namen besser in den Familien-Einstellungen)
  out.calendarPeople = (c.calendarPeople && typeof c.calendarPeople === 'object') ? c.calendarPeople : {};
  const hh = c.household;
  if (hh && Number(hh.portions) > 0) { out.household = { portions: Number(hh.portions), label: String(hh.label || '') }; }
  return out;
}

export function getMyRecipes() { const m = store.get(LS.myRecipes, {}); return (m && typeof m === 'object' && !isArray(m)) ? m : {}; }
export function rebuildRecipes() {
  const m = {};
  const arch = state.archive || {};
  const mine = getMyRecipes();
  Object.keys(arch).forEach(k => {
    const e = arch[k];
    const r = e && normalizeRecipe(e.recipe);
    if (r) { m[r.id] = r; }
  });
  state.currentIds = {};
  ((state.plan && state.plan.recipes) || []).forEach(r => { m[r.id] = r; state.currentIds[r.id] = true; });
  state.myIds = {};
  Object.keys(mine).forEach(k => { const r = normalizeRecipe(mine[k]); if (r) { m[r.id] = r; state.myIds[r.id] = true; } });
  Object.keys(m).forEach(k => { m[k] = householdScale(m[k]); });
  state.recipes = m;
}

/* Haushalt (plan.json content.household): Rezepte für weniger Portionen werden hochgerechnet.
   Es wird immer aufgerundet – Reste fürs Abendessen oder den nächsten Tag sind gewollt. */
// Haushaltsgröße: Familien-Einstellung (alle Geräte) vor plan.json
export function household() {
  const f = getFamSet().household;
  if (f && Number(f.portions) > 0) { return { portions: Number(f.portions), label: String(f.label || '') }; }
  return (state.plan && state.plan.content && state.plan.content.household) || null;
}
function roundUpAmount(a, unit) {
  const u = String(unit || '').toLowerCase();
  const e = 1e-9;
  if (u === 'g' || u === 'ml') { return a >= 100 ? Math.ceil(a / 10 - e) * 10 : Math.ceil(a / 5 - e) * 5; }
  if (u === 'kg' || u === 'l') { return Math.ceil(a * 10 - e) / 10; }
  if (!u || /st(ü|ue)ck|scheibe|dose|zehe|bund|packung|becher|glas|knolle|kopf/.test(u)) { return Math.max(1, Math.ceil(a - e)); }
  return Math.ceil(a * 2 - e) / 2;   // EL, TL, Schuss …: auf halbe aufrunden
}
function householdScale(r) {
  const hh = household();
  if (!hh || !r || !r.servings || r.servings >= hh.portions) { return r; }
  const f = hh.portions / r.servings;
  const out = {};
  let k;
  for (k in r) { if (hasOwn(r, k)) { out[k] = r[k]; } }
  out.ingredients = r.ingredients.map(ing => {
    const c = {};
    let j;
    for (j in ing) { if (hasOwn(ing, j)) { c[j] = ing[j]; } }
    if (ing.amount != null) { c.amount = roundUpAmount(ing.amount * f, ing.unit); }
    return c;
  });
  out.servings = hh.portions;
  out.scaledFrom = r.servings;
  return out;
}

export function applyPlan(raw, source, fetchedAt) {
  const plan = normalizePlan(raw);
  const sig = hash(JSON.stringify(plan.weekPlan));
  const hadPlan = !!state.plan;

  // Archiv: jedes Rezept, das je in plan.json stand, bleibt erhalten
  const archive = store.get(LS.archive, {}) || {};
  const now = todayISO();
  plan.recipes.forEach(r => {
    const prev = archive[r.id];
    archive[r.id] = { recipe: r, firstSeen: (prev && prev.firstSeen) || now, lastSeen: now };
  });
  store.set(LS.archive, archive);

  // frühere lokale Änderungen der aktuellen Woche in die Wochenplanung übernehmen
  migrateOverrides(plan);

  state.plan = plan; state.sig = sig; state.source = source; state.fetchedAt = fetchedAt;
  const wl0 = weatherLoc(); if (wl0 && `${wl0.lat},${wl0.lon}` !== weatherFor) { setTimeout(loadWeather, 0); }
  state.archive = archive; state.loadError = null;
  rebuildRecipes();
  renderAll();
}

/* ---------- Netzwerk: fetch mit Zeitlimit ---------- */
export async function http(url, { method = 'GET', headers = {}, body, timeout = 15000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, { method, headers, body, signal: ctl.signal, cache: 'no-store' });
    return { status: res.status, text: await res.text(), headers: res.headers };
  } catch (err) {
    return { status: 0, text: '', headers: new Headers(), error: ctl.signal.aborted ? 'Zeitüberschreitung' : 'Netzwerkfehler' };
  } finally {
    clearTimeout(timer);
  }
}

/* plan.json laden – bei Fehlern bleibt der gespeicherte Plan */
export async function loadPlan(opts) {
  const manual = !!(opts && opts.manual);
  if (state.loading) { return; }
  state.loading = true; updateStatusUI();

  function finish() {
    state.loading = false; state.lastAttempt = Date.now();
    updateStatusUI(); renderAll();
    syncNow(); // beim Start und bei „Plan neu laden“ auch den Familien-Stand abgleichen
  }
  function fail(msg, isJson) {
    console.warn('plan.json konnte nicht geladen werden:', msg);
    const cached = store.get(LS.plan, null);
    if (!state.plan && cached && cached.data) {
      try { applyPlan(cached.data, 'cache', cached.fetchedAt); } catch (e) { /* defekter Cache */ }
    }
    if (state.plan) {
      state.source = 'cache';
      if (manual || isJson) {
        toast(isJson ? 'plan.json enthält einen Fehler – gespeicherter Plan wird angezeigt.' : 'Keine Verbindung – gespeicherter Plan wird angezeigt.');
      }
    } else {
      state.loadError = msg;
      if (manual) { toast('plan.json konnte nicht geladen werden.'); }
    }
    finish();
  }

  const res = await http(`./plan.json?t=${Date.now()}`);
  if (res.status < 200 || res.status >= 300) { fail(res.status ? `HTTP ${res.status}` : res.error, false); return; }
  let raw;
  try { raw = JSON.parse(res.text); normalizePlan(raw); }
  catch (e) { fail('JSON-Fehler in plan.json', true); return; }

  if (res.headers.get('X-Kueche-Offline') === '1') {
    // Netz nicht erreichbar – der Service Worker hat die gespeicherte Fassung geliefert
    const cached = store.get(LS.plan, null);
    if (!state.plan) { applyPlan((cached && cached.data) || raw, 'cache', (cached && cached.fetchedAt) || null); }
    state.source = 'cache';
    if (manual) { toast('Keine Verbindung – gespeicherter Plan wird angezeigt.'); }
    finish();
    return;
  }
  const ts = Date.now();
  store.set(LS.plan, { data: raw, fetchedAt: ts });
  applyPlan(raw, 'network', ts);
  if (manual) { toast('Plan neu geladen ✓'); }
  finish();
}

/* ---------- Wochen (Schlüssel „2026-W51“) & Pläne ----------
   plan.json liefert den Grundplan (weeks bzw. altes weekPlan),
   LS.plans (lokal + Supabase) speichert die Grundwerte aus dem App-Import
   getrennt von eigenen Anpassungen, pro Feld synchronisiert. Beispiel:
   { "2026-W51": { "monday": { "baseLunch": "suppe", "lunch": null } } }
   Bestehende lunch/dinner-Felder gelten immer als eigene Anpassungen. */
export function weekKeyOf(d) { return `${isoWeekYear(d)}-W${pad(isoWeek(d))}`; }
export function currentWeekKey() { return weekKeyOf(new Date()); }
export function mondayOfKey(key) {
  const m = String(key || '').match(/^(\d{4})-W(\d{1,2})$/);
  if (!m) { return mondayOfThisWeek(); }
  const mon = mondayOf(new Date(+m[1], 0, 4));
  mon.setDate(mon.getDate() + (+m[2] - 1) * 7);
  return mon;
}
export function shiftWeekKey(key, n) { const d = mondayOfKey(key); d.setDate(d.getDate() + 7 * n); return weekKeyOf(d); }
export function weekOffsetOf(key) { return Math.round((mondayOfKey(key) - mondayOfKey(currentWeekKey())) / (7 * 86400000)); }
export function dateOf(key, i) { const d = mondayOfKey(key); d.setDate(d.getDate() + i); return d; }
export function dayIdxOf(d) { return (d.getDay() + 6) % 7; }
export function weekNum(key) { return +String(key).slice(6); }
export function weekRelText(key) {
  const c = currentWeekKey();
  if (key === c) { return 'diese Woche'; }
  if (key === shiftWeekKey(c, 1)) { return 'nächste Woche'; }
  if (key === shiftWeekKey(c, -1)) { return 'letzte Woche'; }
  return '';
}
export function getPlans() { const p = store.get(LS.plans, {}); return (p && typeof p === 'object' && !isArray(p)) ? p : {}; }
const BASE_SLOT = { lunch: 'baseLunch', dinner: 'baseDinner' };
export function hasBaseWeek(key, week = getPlans()[key]) {
  return !!state.plan?.weeks?.[key] || Object.values(week || {}).some(day =>
    day && (hasOwn(day, 'baseLunch') || hasOwn(day, 'baseDinner')));
}
export function fileSlot(key, dayKey, slot, day = getPlans()[key]?.[dayKey]) {
  if (day && hasOwn(day, BASE_SLOT[slot])) { return day[BASE_SLOT[slot]]; }
  const w = state.plan && state.plan.weeks && state.plan.weeks[key];
  const v = w && w[dayKey] ? w[dayKey][slot] : null;
  return v == null ? null : v;
}
export function effectiveWeek(key) {
  key = key || currentWeekKey();
  const up = getPlans()[key] || {};
  const hasBase = hasBaseWeek(key, up);
  return DAYS.map((d, i) => {
    const o = up[d.key] || {};
    const out = { changed: {}, date: dateOf(key, i) };
    SLOTS.forEach(s => {
      const k = s[0];
      const base = fileSlot(key, d.key, k, o);
      const has = hasOwn(o, k);
      out[k] = has ? o[k] : base;
      // Die Markierung bleibt, falls der neue Import zufällig der eigenen Wahl entspricht.
      out.changed[k] = hasBase && has;
    });
    return out;
  });
}
export function weekCount(key) {
  const c = { planned: 0, changed: 0 };
  effectiveWeek(key).forEach(w => {
    SLOTS.forEach(s => { if (w[s[0]]) { c.planned++; } if (w.changed[s[0]]) { c.changed++; } });
  });
  return c;
}
export function setSlot(key, dayKey, slot, id) { setSlots(key, [[dayKey, slot, id]]); }
// Eine Änderung, ein Schreibvorgang. Andere Tabs sehen nie einen halben Tausch.
export function setSlots(key, entries) {
  const all = getPlans();
  const wk = all[key] || {};
  for (const [dayKey, slot, value] of entries) {
    const day = wk[dayKey] || {};
    const id = value || null;
    if (id === fileSlot(key, dayKey, slot, day)) { delete day[slot]; } else { day[slot] = id; }
    if (Object.keys(day).length) { wk[dayKey] = day; } else { delete wk[dayKey]; }
  }
  if (Object.keys(wk).length) { all[key] = wk; } else { delete all[key]; }
  store.set(LS.plans, all);
}
export function revertWeek(key) {
  const all = getPlans();
  const week = all[key];
  if (!week) { return; }
  for (const [dk, day] of Object.entries(week)) {
    delete day.lunch;
    delete day.dinner;
    if (!Object.keys(day).length) { delete week[dk]; }
  }
  if (!Object.keys(week).length) { delete all[key]; }
  store.set(LS.plans, all);
}
export function importWeeks(weeks) {
  const all = getPlans();
  let count = 0, kept = 0, skipped = 0;
  for (const [key, raw] of Object.entries(weeks)) {
    const patch = normalizeWeek(raw, true);
    const week = all[key] || {};
    let accepted = false;
    for (const [dk, fields] of Object.entries(patch)) {
      for (const [slot, id] of Object.entries(fields)) {
        if (id !== null && (typeof id !== 'string' || !hasOwn(state.recipes, id))) { skipped++; continue; }
        const day = week[dk] || {};
        if (hasOwn(day, slot)) { kept++; }
        day[BASE_SLOT[slot]] = id;
        week[dk] = day;
        accepted = true;
      }
    }
    if (accepted) { all[key] = week; count++; }
  }
  if (count) { store.set(LS.plans, all); }
  return { count, kept, skipped };
}
export function setSlotByDate(iso, slot, id) { const d = parseISO(iso); setSlot(weekKeyOf(d), DAYS[dayIdxOf(d)].key, slot, id); }
function slotByDate(iso) { const d = parseISO(iso); return effectiveWeek(weekKeyOf(d))[dayIdxOf(d)]; }
/* frühere „lokale Änderungen“ (nur aktuelle Woche) einmalig in die Wochenplanung übernehmen */
export function migrateOverrides(plan) {
  const ov = store.get(LS.overrides, null);
  if (!plan || !plan.weekPlan || !ov || !ov.days || !Object.keys(ov.days).length) { return; }
  if (ov.sig !== hash(JSON.stringify(plan.weekPlan))) { return; }
  const all = getPlans();
  const wk = all[plan.legacyKey] || {};
  Object.keys(ov.days).forEach(dk => {
    const o = ov.days[dk] || {};
    Object.keys(o).forEach(sl => { if (!wk[dk]) { wk[dk] = {}; } if (!hasOwn(wk[dk], sl)) { wk[dk][sl] = o[sl]; } });
  });
  all[plan.legacyKey] = wk;
  store.set(LS.plans, all);
  store.set(LS.overrides, { sig: null, days: {} });
}
export function planPositions() {
  const m = {};
  const c = currentWeekKey();
  [c, shiftWeekKey(c, 1)].forEach((key, wi) => {
    effectiveWeek(key).forEach((w, i) => {
      SLOTS.forEach((s, j) => {
        const id = w[s[0]];
        if (!id) { return; }
        if (!m[id]) { m[id] = []; }
        m[id].push({ order: wi * 100 + i * 2 + j, text: `${DAYS[i].short + (wi ? ` ${fmtShort(w.date)}` : '')} ${s[1]}` });
      });
    });
  });
  return m;
}

/* ---------- Favoriten & Gekocht ---------- */
export function getFavs() { return store.get(LS.favs, []) || []; }
export function isFav(id) { return getFavs().includes(id); }
export function toggleFav(id) {
  const f = getFavs();
  const on = f.indexOf(id) < 0;
  store.set(LS.favs, on ? f.concat([id]) : f.filter(x => x !== id));
  $$('.fav').forEach(b => {
    if (b.getAttribute('data-id') === id) { setClass(b, 'on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  });
  if (state.filter === 'fav') { renderBook(); }
  toast(on ? 'Zu Favoriten hinzugefügt ★' : 'Aus Favoriten entfernt');
}
function cookedDates(id) { const c = store.get(LS.cooked, {}) || {}; return (c[id] || []).slice().sort(); }
export function lastCooked(id) { const a = cookedDates(id); return a.length ? a[a.length - 1] : null; }
export function cookedOn(id, iso) { return cookedDates(id).includes(iso); }
export function catLabel(c) { return c === 'mittag' ? 'Mittag' : c === 'abend' ? 'Abend' : (c.charAt(0).toUpperCase() + c.slice(1)); }
export function catClass(c) { return c === 'mittag' ? 'mittag' : c === 'abend' ? 'abend' : 'other'; }

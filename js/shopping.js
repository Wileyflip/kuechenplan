/* Küchen-App · shopping.js – Einkaufsliste, Archiv, Standard-Einkauf, Kopieren */
import { $, DAYS, LS, SLOTS, addDaysISO, esc, fmtShort, hasOwn, ico, isArray, isoDate, norm, parseISO, slug, store, toast, todayISO, todayIndex, uid } from './util.js';
import { currentWeekKey, dateOf, dayIdxOf, effectiveWeek, recipeCount, shiftWeekKey, state, weekKeyOf, weekNum } from './state.js';
import { bi, emptyPlanHTML, weekNavHTML } from './views.js';
import { weekRangeText } from './calendar.js';
import { fmtDec, fmtNum } from './cook.js';
import { syncRpc } from './sync.js';

/* =========================================================
   Einkaufsliste
   ========================================================= */
const GROUPS = [
  { key: 'obst',   label: 'Obst & Gemüse',      emoji: '🥕' },
  { key: 'kuehl',  label: 'Kühlregal',          emoji: '🧀' },
  { key: 'vorrat', label: 'Vorrat & Sonstiges', emoji: '🥫' }
];
// Für den zusätzlichen Einkauf gibt es außerdem Drogerie & Haushalt
const ALL_GROUPS = GROUPS.concat([{ key: 'drogerie', label: 'Drogerie & Haushalt', emoji: '🧴' }]);
export function groupOf(key) { for (let i = 0; i < ALL_GROUPS.length; i++) { if (ALL_GROUPS[i].key === key) { return ALL_GROUPS[i]; } } return null; }
export function classifyExtra(name) {
  const k = norm(name);
  const l = learnedCat(k);
  if (l) { return l; }return shopRx('drogerie').test(k) ? 'drogerie' : classify(name, '');
}

// Kategorie-Regeln stehen in plan.json (content.shopRules); gelernte Korrekturen der Familie gehen vor
const shopRxCache = {};

const NEVER_RX = /(?!)/;
function shopRx(key) {
  const src = state.plan && state.plan.content.shopRules && state.plan.content.shopRules[key];
  if (!src) { return NEVER_RX; }
  if (!shopRxCache[key] || shopRxCache[key].src !== src) {
    let r = NEVER_RX;
    try { r = new RegExp(src); } catch (e) { r = NEVER_RX; }
    shopRxCache[key] = { src, rx: r };
  }
  return shopRxCache[key].rx;
}
function learnedCat(k) { const c = getStdState().cat[k]; return c && groupOf(c) ? c : ''; }
export const RX_LEFTOVER = /(^|[ (])reste?( |$)|aufgehoben|vom vortag|vom (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/;

// Reste werden nicht eingekauft. Darum prüfen, ob das Ausgangsgericht eingeplant ist.
// Bei alten Rezepten ohne leftoverFrom helfen Zutatenname und Wochentag im Hinweis.
export function leftoverWarnings(key) {
  const week = effectiveWeek(key);
  const warnings = [];
  let prev;
  week.forEach((day, i) => SLOTS.forEach(([slot, label]) => {
    const r = day[slot] && state.recipes[day[slot]];
    if (!r || !isArray(r.ingredients)) { return; }
    const ingredient = r.ingredients.find(g => RX_LEFTOVER.test(norm(`${g.name} ${g.note}`)));
    if (!ingredient && !r.leftoverFrom) { return; }
    const hint = norm(ingredient ? `${ingredient.name} ${ingredient.note} ${r.title}` : r.title);
    const weekday = DAYS.findIndex(d => hint.includes(`vom ${d.de}`));
    const sourceIndex = weekday < 0 ? i - 1 : weekday;
    let source = week[sourceIndex];
    if (sourceIndex < 0 || (i === 0 && sourceIndex === 6)) {
      if (!prev) { prev = effectiveWeek(shiftWeekKey(key, -1)); }
      source = prev[6];
    }
    const required = state.recipes[r.leftoverFrom];
    const name = required ? required.title : (ingredient ? ingredient.name.replace(/^reste?\s+vom\s+/i, '').replace(/\s+vom\s+\S+$/i, '') : '');
    const words = slug(name).split('-').filter(w => w.length > 2 && !RX_LEFTOVER.test(w));
    const matches = id => {
      const candidate = state.recipes[id];
      if (!candidate || id === r.id) { return false; }
      if (r.leftoverFrom) { return id === r.leftoverFrom; }
      return words.length && words.every(w => norm(candidate.title).includes(w));
    };
    if (source.date < day.date && (matches(source.lunch) || matches(source.dinner))) { return; }
    warnings.push({
      iso: isoDate(day.date), slot,
      message: `${DAYS[i].short} ${fmtShort(day.date)} ${label} · ${name ? `„${name}“` : 'Das Gericht'} fehlt am ${DAYS[dayIdxOf(source.date)].long}. Sind noch Reste da?`
    });
  }));
  return warnings;
}

function shoppingWarnings(dates) {
  const keys = new Set(dates.map(iso => weekKeyOf(parseISO(iso))));
  return Array.from(keys).flatMap(key => leftoverWarnings(key)).filter(w => dates.includes(w.iso));
}

const NOUNS = [
  ['Banane', 'Bananen'], ['Apfel', 'Äpfel'], ['Ei', 'Eier'], ['Zitrone', 'Zitronen'], ['Limette', 'Limetten'],
  ['Orange', 'Orangen'], ['Karotte', 'Karotten'], ['Möhre', 'Möhren'], ['Fenchelknolle', 'Fenchelknollen'],
  ['Süßkartoffel', 'Süßkartoffeln'], ['Kartoffel', 'Kartoffeln'], ['Lachsfilet', 'Lachsfilets'], ['Zwiebel', 'Zwiebeln'],
  ['Knoblauchzehe', 'Knoblauchzehen'], ['Tomate', 'Tomaten'], ['Gurke', 'Gurken'], ['Birne', 'Birnen'],
  ['Avocado', 'Avocados'], ['Weizentortilla', 'Weizentortillas'], ['Tortilla', 'Tortillas'], ['Paprika', 'Paprika'],
  ['Zucchini', 'Zucchini'], ['Zwieback', 'Zwieback'], ['Brötchen', 'Brötchen'], ['Kiwi', 'Kiwis'], ['Mango', 'Mangos']
];
const ADJ_RX = /^(reife|reifer|reif|große|großer|groß|grosse|kleine|kleiner|klein|zarte|zarter|zart|milde|milder|mild|frische|frischer|frisch)\s+/i;

function classify(name, aisle) {
  const a = norm(aisle);
  if (/^(obst|gemuse)/.test(a)) { return 'obst'; }
  if (/^kuhl/.test(a)) { return 'kuehl'; }
  if (/^(vorrat|sonst)/.test(a)) { return 'vorrat'; }
  const n = norm(name);
  const l = learnedCat(n);
  if (l && l !== 'drogerie') { return l; }
  if (shopRx('vorratFirst').test(n)) { return 'vorrat'; }
  if (shopRx('kuehl').test(n)) { return 'kuehl'; }
  if (shopRx('obst').test(n)) { return 'obst'; }
  return 'vorrat';
}
function isShoppable(ing) {
  if (ing.shop === false) { return false; }
  return !RX_LEFTOVER.test(norm(`${ing.name} ${ing.note || ''}`));
}
function canonName(name) {
  let n = String(name || '').replace(/\s+/g, ' ').trim();
  const stripped = n.replace(ADJ_RX, '');
  if (stripped) { n = stripped; }
  const parts = n.split(' ');
  const last = parts.pop();
  const prefix = parts.length ? `${parts.join(' ')} ` : '';
  const ln = norm(last);
  for (let i = 0; i < NOUNS.length; i++) {
    if (norm(NOUNS[i][0]) === ln || norm(NOUNS[i][1]) === ln) {
      return { key: norm(prefix + NOUNS[i][0]), sing: prefix + NOUNS[i][0], plur: prefix + NOUNS[i][1] };
    }
  }
  return { key: norm(n), sing: n, plur: n };
}
function canonUnit(u) {
  const n = norm(u).replace(/\.$/, '').trim();
  if (n === 'kg') { return { key: 'g', f: 1000 }; }
  if (n === 'g') { return { key: 'g', f: 1 }; }
  if (n === 'l') { return { key: 'ml', f: 1000 }; }
  if (n === 'cl') { return { key: 'ml', f: 10 }; }
  if (n === 'ml') { return { key: 'ml', f: 1 }; }
  if (n === 'el') { return { key: 'EL', f: 1 }; }
  if (n === 'tl') { return { key: 'TL', f: 1 }; }
  if (/^scheiben?$/.test(n)) { return { key: 'Scheibe', f: 1, plur: 'Scheiben' }; }
  if (/^kleine dosen?$/.test(n)) { return { key: 'kleine Dose', f: 1, plur: 'kleine Dosen' }; }
  if (/^dosen?$/.test(n)) { return { key: 'Dose', f: 1, plur: 'Dosen' }; }
  if (/^prisen?$/.test(n)) { return { key: 'Prise', f: 1, plur: 'Prisen' }; }
  if (/^(stuck|stk)$/.test(n)) { return { key: '', f: 1 }; }
  if (!n) { return { key: '', f: 1 }; }
  return { key: u, f: 1, plur: u };
}
function fmtUnitQty(p) {
  const k = p.unit.key;
  const v = p.sum;
  if (k === 'g') { return v >= 1000 ? `${fmtDec(v / 1000)} kg` : `${fmtNum(v, 'g')} g`; }
  if (k === 'ml') { return v >= 1000 ? `${fmtDec(v / 1000)} l` : `${fmtNum(v, 'ml')} ml`; }
  return `${fmtNum(v, '')} ${Math.abs(v - 1) > 1e-9 && p.unit.plur ? p.unit.plur : k}`;
}

/* ---------- Zustand der Einkaufsliste (nur localStorage) ----------
   days    : welche Wochentage eingekauft werden (Mo..So)
   checked : im Supermarkt abgehakt          (Schlüssel g:… / c:…)
   hidden  : „Hab ich da“ – ausgeblendet     (wiederherstellbar)
   edits   : angepasste Menge/Name/Kategorie berechneter Zutaten
   custom  : eigene Artikel { id, qty, name, group }                  */
const ALL_DAYS = DAYS.map((d, i) => i);
const SHOP_QUICK = [
  { key: 'all',   label: 'Ganze Woche', days: ALL_DAYS },
  { key: 'mo-mi', label: 'Mo–Mi',       days: [0, 1, 2] },
  { key: 'do-so', label: 'Do–So',       days: [3, 4, 5, 6] },
  { key: 'rest',  label: 'Ab heute',    days: null }
];
export const shopUi = { editKey: null, resetArmed: false, resetTimer: null, hiddenOpen: false, week: null, pane: 'meals', stdEdit: false };
const compactShop = window.matchMedia('(max-width:700px)');
compactShop.addEventListener('change', () => {
  const picker = $('#view-shop .shop-days');
  if (picker) { picker.open = !compactShop.matches; }
});

function weekDates(key, idxs) { return idxs.map(i => isoDate(dateOf(key, i))); }
function restOfWeekDates() {
  const out = [];
  const key = currentWeekKey();
  for (let i = todayIndex(); i < 7; i++) { out.push(isoDate(dateOf(key, i))); }return out;
}
function defaultShop() { return { dates: weekDates(currentWeekKey(), ALL_DAYS), checked: {}, hidden: {}, edits: {}, custom: [] }; }
export function parseQtyName(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  const m = t.match(/^(\d+(?:[.,]\d+)?\s*(?:x|g|kg|ml|l|stk\.?|stück|pck\.?|päckchen|pakete?|packungen?|flaschen?|dosen?|gläser|glas|becher|bund|beutel|tüten?|rollen?|säcke?|sack|kisten?|netze?|tafeln?|scheiben?)?)\s+(.+)$/i);
  if (m) { return { qty: m[1].replace(/\s+$/, ''), name: m[2] }; }
  return { qty: '', name: t };
}
export function shopViewWeek() { return shopUi.week || currentWeekKey(); }
function quickDates(q, key) { return q.key === 'rest' ? restOfWeekDates() : weekDates(key, q.days); }
function selectedDates(shop) {
  const seen = {};
  const out = [];
  shop.dates.forEach(x => { if (/^\d{4}-\d{2}-\d{2}$/.test(x) && !seen[x]) { seen[x] = 1; out.push(x); } });
  return out.sort();
}
function sameDays(a, b) { a = a.slice().sort(); b = b.slice().sort(); return a.length === b.length && a.join(',') === b.join(','); }
function dayShortOf(iso) { const d = parseISO(iso); return `${DAYS[dayIdxOf(d)].short} ${fmtShort(d)}`; }
function daysDesc(shop) {
  const sel = selectedDates(shop);
  if (!sel.length) { return 'keine Tage gewählt'; }
  const k0 = weekKeyOf(parseISO(sel[0]));
  if (sameDays(sel, weekDates(k0, ALL_DAYS))) { return `ganze KW ${weekNum(k0)}`; }
  const parts = [];
  let start = sel[0];
  let prev = sel[0];
  function flush() {
    if (start === prev) { parts.push(dayShortOf(start)); }
    else if (addDaysISO(start, 1) === prev) { parts.push(dayShortOf(start)); parts.push(dayShortOf(prev)); }
    else { parts.push(`${dayShortOf(start)}–${dayShortOf(prev)}`); }
  }
  for (let i = 1; i < sel.length; i++) {
    if (sel[i] === addDaysISO(prev, 1)) { prev = sel[i]; } else { flush(); start = prev = sel[i]; }
  }
  flush();
  return parts.join(', ');
}

// Die im Kalender angezeigte Woche kann von den ausgewählten Tagen abweichen.
function selectionSummary(sel, description) {
  if (!sel.length) { return 'Keine Tage gewählt'; }
  const first = parseISO(sel[0]);
  const key = weekKeyOf(first);
  if (sameDays(sel, weekDates(key, ALL_DAYS))) {
    return `KW ${weekNum(key)} · ${weekRangeText(first, first.getFullYear() !== new Date().getFullYear())}`;
  }
  if (description.length <= 25) { return description; }
  const weeks = new Set(sel.map(iso => weekKeyOf(parseISO(iso))));
  return weeks.size === 1 ? `${sel.length} Tage · KW ${weekNum(key)}` : `${sel.length} Tage in ${weeks.size} Wochen`;
}

export function getShop() {
  let s = store.get(LS.shop, null);
  let changed = false;
  if (!s || typeof s !== 'object') {
    s = defaultShop(); changed = true;
    // eigene Punkte aus der alten Einkaufsliste übernehmen
    const old = store.get(LS.shopOld, null);
    if (old && isArray(old.custom)) {
      old.custom.forEach(c => {
        if (c && c.text && !c.checked) { const pq = parseQtyName(c.text); s.custom.push({ id: c.id || uid(), qty: pq.qty, name: pq.name, group: c.group || classify(c.text, '') }); }
      });
    }
  }
  if (!isArray(s.dates)) {
    // ältere Version: Wochentage (Mo–So) der aktuellen Woche → konkrete Daten
    const ck = currentWeekKey();
    if (isArray(s.days) && s.days.length === 7) { s.dates = []; s.days.forEach((on, i) => { if (on) { s.dates.push(isoDate(dateOf(ck, i))); } }); }
    else { s.dates = defaultShop().dates; }
    changed = true;
  }
  if (hasOwn(s, 'days') || hasOwn(s, 'sig')) { delete s.days; delete s.sig; changed = true; }
  ['checked', 'hidden', 'edits'].forEach(k => { if (!s[k] || typeof s[k] !== 'object' || isArray(s[k])) { s[k] = {}; } });
  if (!isArray(s.custom)) { s.custom = []; }
  const t = todayISO();
  if (s.dates.length && s.dates.every(x => x < t)) {
    // gewählte Tage liegen alle in der Vergangenheit → neue Einkaufsrunde, offene eigene Artikel bleiben
    const keep = s.custom.filter(c => { const k = `c:${c.id}`; return !s.checked[k] && !s.hidden[k]; });
    try { archiveShop(s, 'neue Runde'); } catch (e) { /* Archiv ist Zugabe – nie den Einkauf blockieren */ }
    s = defaultShop(); s.dates = restOfWeekDates(); s.custom = keep; changed = true;
  }
  if (changed) { store.set(LS.shop, s); }
  return s;
}
export function saveShop(s) { store.set(LS.shop, s); }
function itemText(it) { return (it.pre ? `${it.pre} ` : '') + it.name + (it.post ? ` (${it.post})` : ''); }

function buildShopping(shop) {
  const map = {};
  const order = [];
  function addRecipe(id, use) {
    const r = id && state.recipes[id];
    if (!r) { return; }
    r.ingredients.forEach(ing => {
      if (!isShoppable(ing)) { return; }
      const c = canonName(ing.name);
      if (!c.key) { return; }
      let it = map[c.key];
      if (!it) { it = map[c.key] = { canon: c, group: classify(ing.name, ing.aisle), parts: {}, partOrder: [], uses: [] }; order.push(c.key); }
      const u = canonUnit(ing.unit);
      let p = it.parts[u.key];
      if (!p) { p = it.parts[u.key] = { unit: u, sum: 0, num: false, vague: false }; it.partOrder.push(u.key); }
      if (ing.amount != null) { p.sum += ing.amount * u.f; p.num = true; } else { p.vague = true; }
      if (it.uses.indexOf(use) < 0) { it.uses.push(use); }
    });
  }
  const sel = selectedDates(shop);
  const weeksCache = {};
  const multi = sel.length > 0 && weekKeyOf(parseISO(sel[0])) !== weekKeyOf(parseISO(sel[sel.length - 1]));
  sel.forEach(iso => {
    const d = parseISO(iso);
    const key = weekKeyOf(d);
    const i = dayIdxOf(d);
    const wk = weeksCache[key] || (weeksCache[key] = effectiveWeek(key));
    const pre = `${DAYS[i].short + (multi ? ` ${fmtShort(d)}` : '')} `;
    addRecipe(wk[i].lunch, `${pre}Mittag`);
    addRecipe(wk[i].dinner, `${pre}Abend`);
  });
  const items = order.map(k => {
    const it = map[k];
    const c = it.canon;
    const numParts = [];
    let vague = false;
    it.partOrder.forEach(uk => { const p = it.parts[uk]; if (p.num) { numParts.push(p); } if (p.vague) { vague = true; } });
    let pre = '';
    let post = '';
    let name = c.plur;
    if (numParts.length === 1 && !vague) {
      const p0 = numParts[0];
      if (!p0.unit.key) { pre = fmtNum(p0.sum, ''); name = Math.abs(p0.sum - 1) < 1e-9 ? c.sing : c.plur; }
      else { pre = fmtUnitQty(p0); }
    } else if (numParts.length) {
      post = numParts.map(p => p.unit.key ? fmtUnitQty(p) : `${fmtNum(p.sum, '')} Stk.`).join(' + ') + (vague ? ' + etwas' : '');
    }
    const key = `g:${c.key}`;
    const ed = shop.edits[key];
    const item = { key, custom: false, uses: it.uses, calc: { pre, name, post, group: it.group } };
    if (ed) { item.pre = ed.qty || ''; item.name = ed.name || name; item.post = ''; item.group = ed.group || it.group; item.edited = true; }
    else { item.pre = pre; item.name = name; item.post = post; item.group = it.group; item.edited = false; }
    return item;
  });
  shop.custom.forEach(c => {
    items.push({ key: `c:${c.id}`, id: c.id, custom: true, uses: [], pre: c.qty || '', name: c.name || '', post: '', group: c.group || 'vorrat', edited: false });
  });
  const stdNames = stdNameSet();
  items.forEach(it => {
    it.isStd = it.custom && !!stdNames[norm(it.name)];
    it.text = itemText(it);
    it.sort = norm(it.name);
    it.done = !!shop.checked[it.key];
    it.hidden = !!shop.hidden[it.key];
  });
  return items;
}
function byShopSort(a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; }

function shopItemHTML(it) {
  const key = esc(it.key);
  const pm = it.custom && !it.post ? String(it.name).match(/^(.*?)\s*\((.+)\)\s*$/) : null;
  const label = (it.pre ? `<b>${esc(it.pre)}</b> ` : '') + (pm ? `${esc(pm[1])} <span class="post sub">${esc(pm[2])}</span>` : esc(it.name)) + (it.post ? ` <span class="post">(${esc(it.post)})</span>` : '');
  return `<li><button class="shop-item${it.done ? ' done' : ''}" data-action="shop-check" data-key="${key}" aria-pressed="${it.done}"><span class="bi start"><span class="box">${ico('check')}</span><span class="txt">${label}${it.custom ? `<span class="own">${it.isStd ? 'Standard' : 'zusätzlich'}</span>` : ''}${it.edited ? '<span class="edited">angepasst</span>' : ''}${it.uses.length ? `<span class="uses">${esc(it.uses.join(', '))}</span>` : ''}</span></span></button>${it.custom && !it.isStd ? `<button class="s-tool s-star" data-action="std-remember" data-key="${key}" aria-label="Als Standard merken" title="Als Standard merken">${bi('star')}</button>` : ''}<button class="s-tool" data-action="shop-edit" data-key="${key}" aria-label="Bearbeiten" title="Menge oder Name ändern">${bi('edit')}</button><button class="s-tool s-hide" data-action="shop-hide" data-key="${key}" aria-label="Hab ich da – von der Liste nehmen" title="Hab ich da / Entfernen">${bi('x')}</button></li>`;
}

export function renderShop() {
  const el = $('#view-shop');
  if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
  const prevInput = $('#shopInput');
  const prevVal = prevInput ? prevInput.value : '';
  const prevGroupEl = $('#shopGroup');
  const prevGroup = prevGroupEl ? prevGroupEl.value : 'auto';
  const shop = getShop();
  const items = buildShopping(shop);
  const visible = items.filter(x => !x.hidden);
  const hiddenItems = items.filter(x => x.hidden).sort(byShopSort);
  const meals = visible.filter(x => !x.custom);
  const extra = visible.filter(x => x.custom);
  function openOf(l) { return l.filter(x => !x.done).length; }
  const mOpen = openOf(meals);
  const xOpen = openOf(extra);
  const done = visible.length - mOpen - xOpen;
  const sel = selectedDates(shop);
  const description = daysDesc(shop);

  let html = `<div class="card shop-head"><div class="shop-title"><h2>Einkaufsliste</h2><p class="muted"><b>${mOpen + xOpen} offen</b><span class="sh-detail"> (${mOpen} für Gerichte, ${xOpen} zusätzlich)</span>${done ? ` · ${done} erledigt` : ''}${hiddenItems.length ? ` · ${hiddenItems.length} ausgeblendet` : ''}</p></div><div class="shop-actions"><button class="btn primary" data-action="shop-copy" aria-label="Für WhatsApp kopieren" title="Für WhatsApp kopieren">${bi('share', 'Für WhatsApp kopieren')}</button><button class="btn ${shopUi.resetArmed ? 'danger confirm' : 'soft'}" data-action="shop-reset" aria-label="Liste zurücksetzen" title="Liste zurücksetzen">${bi('undo', shopUi.resetArmed ? 'Wirklich zurücksetzen?' : 'Liste zurücksetzen')}</button></div></div>`;

  // Handy & Hochformat: zwei Reiter statt zwei Spalten
  html += `<div class="seg shop-tabs" role="group" aria-label="Einkaufsliste"><button class="${shopUi.pane === 'meals' ? 'active' : ''}" aria-pressed="${shopUi.pane === 'meals'}" data-action="shop-pane" data-p="meals">Für die Gerichte <span class="st-n">${mOpen}</span></button><button class="${shopUi.pane === 'extra' ? 'active' : ''}" aria-pressed="${shopUi.pane === 'extra'}" data-action="shop-pane" data-p="extra">Zusätzlich <span class="st-n">${xOpen}</span></button></div>`;

  html += `<div class="shop-split pane-${shopUi.pane}"><div class="shop-col shop-meals">`;
  html += `<h2 class="col-h">${ico('cart')}Für die Gerichte <small>${esc(description)}</small></h2>`;

  // Tage- & Mahlzeiten-Auswahl (auch über Wochengrenzen)
  const vk = shopViewWeek();

  const vweek = effectiveWeek(vk);
  const tIso = todayISO();
  const open = el.querySelector('.shop-days')?.open ?? !compactShop.matches;
  html += `<details class="card shop-days"${open ? ' open' : ''}><summary><span>${esc(selectionSummary(sel, description))}</span><b>Tage ändern${ico('chevD')}</b></summary>`;
  if (description.length > 25) { html += `<p class="sd-selection">${esc(description)}</p>`; }
  html += `<div class="sd-top"><div class="sd-label">Einkaufen für</div>${weekNavHTML('shop-week', vk, '')}</div><div class="sd-wrap"><div class="sd-row">`;
  vweek.forEach((w, i) => {
    const iso = isoDate(w.date);
    const on = sel.includes(iso);
    const n = (w.lunch ? 1 : 0) + (w.dinner ? 1 : 0);
    const count = `${n} Gericht${n === 1 ? '' : 'e'}`;
    html += `<button class="sd-day${on ? ' on' : ''}${iso === tIso ? ' today' : ''}${iso < tIso ? ' past' : ''}" data-action="shop-day" data-date="${iso}" aria-pressed="${on}" aria-label="${DAYS[i].long} ${fmtShort(w.date)}, ${count}"><b>${DAYS[i].short}</b><span>${fmtShort(w.date)}</span><span>${n ? count : '–'}</span></button>`;
  });
  html += '</div><div class="sd-quick">';
  SHOP_QUICK.forEach(q => {
    if (q.key === 'rest' && vk !== currentWeekKey()) { return; }
    const active = sameDays(sel, quickDates(q, vk));
    html += `<button class="chip${active ? ' active' : ''}" data-action="shop-quick" data-q="${q.key}" aria-pressed="${active}">${bi('', q.label)}</button>`;
  });
  html += '</div></div></details>';

  shoppingWarnings(sel).forEach(w => {
    html += `<p class="leftover-warning" role="status">${esc(w.message)} Bitte prüfe die Zutaten vor dem Einkauf.</p>`;
  });
  html += '<div class="shop-groups">';
  GROUPS.forEach(g => {
    const list = meals.filter(x => (groupOf(x.group) && x.group !== 'drogerie' ? x.group : 'vorrat') === g.key);
    list.sort((a, b) => { if (a.done !== b.done) { return a.done ? 1 : -1; } return byShopSort(a, b); });
    html += `<section class="shop-group g-${g.key}"><div class="sg-head"><h3>${g.emoji} ${esc(g.label)}</h3><span class="sg-count">${list.length ? `${openOf(list)} offen` : '–'}</span></div><ul class="shop-list">${list.length ? list.map(shopItemHTML).join('') : `<li class="sg-empty">${sel.length ? 'Nichts nötig.' : 'Wähle oben mindestens einen Tag.'}</li>`}</ul></section>`;
  });
  html += '</div></div>';

  // ---------- rechte Spalte: zusätzlicher Einkauf ----------
  html += `<div class="shop-col shop-extra"><h2 class="col-h">${ico('plus')}Zusätzlich <small>Vorrat, Frühstück, Haushalt</small></h2>`;
  html += `<div class="card add-row"><input id="shopInput" type="text" maxlength="60" placeholder="+ Artikel, z. B. 2 Pakete Kaffee" autocomplete="off"><div class="select-wrap"><select id="shopGroup" aria-label="Kategorie"><option value="auto">Kategorie automatisch</option>${ALL_GROUPS.map(g => `<option value="${g.key}">${esc(g.label)}</option>`).join('')}</select>${ico('chevD')}</div><button class="btn terra" data-action="shop-add">${bi('plus', 'Hinzufügen')}</button></div>`;
  html += '<div class="card extra-list">';
  if (extra.length) {
    ALL_GROUPS.forEach(g => {
      const list = extra.filter(x => (groupOf(x.group) ? x.group : 'vorrat') === g.key);
      if (!list.length) { return; }
      list.sort((a, b) => { if (a.done !== b.done) { return a.done ? 1 : -1; } return byShopSort(a, b); });
      html += `<div class="xg-h g-${g.key}">${g.emoji} ${esc(g.label)}<span>${openOf(list)} offen</span></div><ul class="shop-list">${list.map(shopItemHTML).join('')}</ul>`;
    });
  } else {
    html += '<p class="x-empty">Noch nichts zusätzlich auf der Liste. Tippe unten auf einen Standard-Artikel oder gib oben etwas ein.</p>';
  }
  html += '</div>';
  html += suggestCardHTML(shop) + stdCardHTML(shop);
  html += '</div></div>';

  // Bereits vorhanden / Ausgeblendet
  html += `<div class="card shop-hidden"><button class="sh-toggle${shopUi.hiddenOpen ? ' open' : ''}" data-action="shop-hidden-toggle" aria-expanded="${shopUi.hiddenOpen}"><span class="bi start">${ico('chevD', 'chev')}<span>Bereits vorhanden / Ausgeblendet</span><span class="sh-count">${hiddenItems.length}</span></span></button>`;
  if (shopUi.hiddenOpen) {
    html += hiddenItems.length
      ? `<ul class="sh-list">${hiddenItems.map(it => `<li><button class="sh-item" data-action="shop-restore" data-key="${esc(it.key)}"><span class="bi start"><span class="sh-name">${esc(it.text)}</span><span class="sh-restore">${ico('undo')}Wiederherstellen</span></span></button></li>`).join('')}</ul>`
      : '<p class="sh-empty">Noch nichts ausgeblendet. Tippe bei einer Zutat auf ✕, wenn du sie schon zu Hause hast.</p>';
  }
  html += '</div>';

  el.innerHTML = html;
  if (prevVal) { $('#shopInput').value = prevVal; }
  if (prevGroup) { $('#shopGroup').value = prevGroup; }
}

/* ---------- Einkaufs-Archiv: abgeschlossene Listen, nur anhängen ---------- */
let archFreqCache = null;

let archPullAt = 0;
export function getArch() {
  let a = store.get(LS.archiv, null);
  if (!a || typeof a !== 'object') { a = {}; }
  if (!isArray(a.list)) { a.list = []; }
  if (!isArray(a.queue)) { a.queue = []; }
  return a;
}
function saveArch(a) {
  a.list.sort((x, y) => x.datum < y.datum ? 1 : x.datum > y.datum ? -1 : 0);
  if (a.list.length > 500) { a.list = a.list.slice(0, 500); }
  store.set(LS.archiv, a); archFreqCache = null;
}
export function archAdd(entries, fromServer) {
  const a = getArch();
  const have = {};
  let n = 0;
  a.list.forEach(e => { have[e.cid] = 1; });
  (entries || []).forEach(e => {
    if (e && e.cid && /^\d{4}-\d{2}-\d{2}$/.test(e.datum || '') && !have[e.cid]) { have[e.cid] = 1; a.list.push(e); if (!fromServer) { a.queue.push(e.cid); } n++; }
  });
  if (n) { saveArch(a); }
  return n;
}
function archiveShop(shop, why) {
  const items = buildShopping(shop).filter(it => !it.hidden);
  if (!items.some(it => it.done || it.custom)) { return; }
  archAdd([{ cid: `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, datum: todayISO(), quelle: 'app', grund: why, tage: selectedDates(shop),
    artikel: items.map(it => {
      const o = { name: it.name, group: it.group };
      if (it.pre) { o.qty = it.pre; }
      if (it.done) { o.gekauft = true; }
      if (it.custom) { o.extra = true; }
      return o;
    }) }]);
}
export function archiveSync(cfg, force) {
  const a = getArch();
  if (a.queue.length) {
    const by = {}; a.list.forEach(e => { by[e.cid] = e; });
    const send = a.queue.map(c => by[c]).filter(Boolean).slice(0, 200);
    if (send.length) {
      syncRpc(cfg, 'kueche_archiv_add', { p_entries: send }, (err, status) => {
        if (err || status !== 200) { return; }
        const b = getArch();
        const sent = {};
        send.forEach(e => { sent[e.cid] = 1; });
        b.queue = b.queue.filter(c => !sent[c]);
        saveArch(b);
      });
    } else { a.queue = []; saveArch(a); }
  }
  if (!force && Date.now() - archPullAt < 10 * 60 * 1000) { return; }
  archPullAt = Date.now();
  syncRpc(cfg, 'kueche_archiv_list', { p_limit: 500 }, (err, status, text, list) => {
    if (err || status !== 200 || !isArray(list)) { return; }
    if (archAdd(list, true) && state.view === 'shop') { renderShop(); }
  });
}
function archFreq() {
  if (archFreqCache) { return archFreqCache; }
  const m = {};
  getArch().list.forEach(e => {
    const seen = {};
    (e.artikel || []).forEach(x => {
      if (!x || !x.name) { return; }
      const k = norm(x.name);
      if (seen[k]) { return; }
      seen[k] = 1;
      const f = m[k] || (m[k] = { name: x.name, group: x.group, n: 0, last: '' });
      f.n++; if (e.datum > f.last) { f.last = e.datum; }
    });
  });
  archFreqCache = m;
  return m;
}
function lastExtraList() {
  const l = getArch().list;
  for (let i = 0; i < l.length; i++) {
    const ex = (l[i].artikel || []).filter(x => x && x.name && x.extra);
    if (ex.length) { return { entry: l[i], items: ex }; }
  }
  return null;
}
function suggestCardHTML(shop) {
  const f = archFreq();
  const std = stdNameSet();
  const onList = shopCustomByName(shop);
  let sug = [];
  Object.keys(f).forEach(k => { if (f[k].n >= 2 && !std[k] && !onList[k]) { sug.push(f[k]); } });
  sug.sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1));
  sug = sug.slice(0, 8);
  const last = lastExtraList();
  const lastNew = last ? last.items.filter(x => !onList[norm(x.name)]) : [];
  if (!sug.length && !lastNew.length) { return ''; }
  let html = `<div class="card std-card sug-card"><div class="std-head"><div><h3>${ico('refresh')}Aus früheren Einkäufen</h3><p class="muted">Häufig gekauft, aber noch kein Standard.</p></div></div>`;
  if (lastNew.length) {
    html += `<button class="btn soft sug-last" data-action="arch-repeat">${bi('undo', `Zusätzliches vom ${fmtShort(parseISO(last.entry.datum))} übernehmen (${lastNew.length})`)}</button>`;
  }
  if (sug.length) {
    html += `<div class="std-chips">${sug.map(x => `<button class="std-tile" data-action="arch-add" data-k="${esc(norm(x.name))}">${stdTileInner({ name: x.name, qty: `${x.n}× gekauft` }, false)}</button>`).join('')}</div>`;
  }
  return `${html}</div>`;
}
export function archAddToList(k) {
  const f = archFreq()[k]; if (!f) { return; }
  const s = getShop();
  if (shopCustomByName(s)[k]) { return; }
  s.custom.push({ id: uid(), qty: '', name: f.name, group: groupOf(f.group) ? f.group : classifyExtra(f.name) });
  saveShop(s); renderShop(); toast(`„${f.name}“ auf der Liste ✓`);
}
export function archRepeat() {
  const last = lastExtraList();if (!last) { return; }
  const s = getShop();
  const on = shopCustomByName(s);
  let n = 0;
  last.items.forEach(x => {
    if (on[norm(x.name)]) { return; }
    const it = { id: uid(), qty: x.qty || '', name: x.name, group: groupOf(x.group) ? x.group : classifyExtra(x.name) };
    s.custom.push(it); on[norm(x.name)] = it; n++;
  });
  saveShop(s);renderShop();toast(`${n} Artikel von der letzten Liste übernommen ✓`);
}

/* ---------- Standard-Einkauf: Vorlagen aus plan.json + eigene Änderungen (synchronisiert) ---------- */
export function parseStdSections(raw) {
  // erlaubt: { sections: [ { title, group, note, items: ["Name" | {name, qty}] } ] }  oder  [ {name, qty, group, section} ]
  const out = [];

  const byTitle = {};
  function sec(title, group, note) {
    const k = norm(title);
    if (!byTitle[k]) { byTitle[k] = { title, group, note: note || '', items: [] }; out.push(byTitle[k]); }
    else if (note && !byTitle[k].note) { byTitle[k].note = note; }
    return byTitle[k];
  }
  function item(x, group, section) {
    const o = typeof x === 'string' ? { name: x } : x;
    if (!o || !o.name) { return; }
    const name = String(o.name).trim();
    const g = groupOf(o.group) ? o.group : (group || classifyExtra(name));
    const t = o.section || section || groupOf(g).label;
    sec(t, g).items.push({ id: o.id || slug(name), name, qty: o.qty ? String(o.qty) : '', group: g, section: t });
  }
  if (raw && isArray(raw.sections)) {
    raw.sections.forEach(x => {
      if (!x || !x.title) { return; }
      const g = groupOf(x.group) ? x.group : 'vorrat';
      sec(x.title, g, x.note);
      (isArray(x.items) ? x.items : []).forEach(it => { item(it, g, x.title); });
    });
  } else if (isArray(raw)) {
    raw.forEach(it => { item(it, null, null); });
  }
  return out;
}
export function getStdState() {
  let v = store.get(LS.shopStd, null);
  if (!v || typeof v !== 'object') { v = {}; }
  if (!v.add || typeof v.add !== 'object' || isArray(v.add)) { v.add = {}; }
  if (!v.del || typeof v.del !== 'object' || isArray(v.del)) { v.del = {}; }
  if (!v.cat || typeof v.cat !== 'object' || isArray(v.cat)) { v.cat = {}; }
  return v;
}
function stdSections() {
  const st = getStdState();
  const base = (state.plan && state.plan.shopStandard) || [];
  const out = [];
  const byTitle = {};
  const seen = {};
  base.forEach(sx => {
    const c = { title: sx.title, group: sx.group, note: sx.note, items: [] };
    sx.items.forEach(it => { if (!st.del[it.id] && !seen[it.id]) { seen[it.id] = 1; c.items.push(it); } });
    out.push(c); byTitle[norm(sx.title)] = c;
  });
  Object.keys(st.add).forEach(id => {
    const it = st.add[id];
    if (!it || !it.name || st.del[id] || seen[id]) { return; }
    seen[id] = 1;
    const g = groupOf(it.group) ? it.group : 'vorrat';
    const t = it.section || groupOf(g).label;
    let c = byTitle[norm(t)];
    if (!c) { c = byTitle[norm(t)] = { title: t, group: g, note: '', items: [] }; out.push(c); }
    c.items.push({ id, name: it.name, qty: it.qty || '', group: g, section: t });
  });
  return out.filter(c => c.items.length);
}
function stdFind(id) {
  const list = stdSections();
  for (let i = 0; i < list.length; i++) { for (let j = 0; j < list[i].items.length; j++) { if (list[i].items[j].id === id) { return list[i].items[j]; } } }
  return null;
}
function stdNameSet() { const m = {}; stdSections().forEach(c => { c.items.forEach(it => { m[norm(it.name)] = it.id; }); }); return m; }
export function shopCustomByName(shop) {
  const m = {};
  shop.custom.forEach(c => { if (!shop.hidden[`c:${c.id}`]) { m[norm(c.name)] = c; } });
  return m;
}
function stdCardHTML(shop) {
  const secs = stdSections();
  const onList = shopCustomByName(shop);
  const st = getStdState();
  const delN = Object.keys(st.del).length;
  let html = `<div class="card std-card${shopUi.stdEdit ? ' editing' : ''}"><div class="std-head"><div><h3>${ico('star')}Standard-Einkauf</h3><p class="muted">${shopUi.stdEdit ? 'Tippe auf ✕, um einen Artikel aus den Standards zu entfernen.' : 'Ein Tipp setzt den Artikel auf die Liste, noch ein Tipp nimmt ihn wieder runter.'}</p></div><button class="btn small ${shopUi.stdEdit ? 'primary' : 'soft'}" data-action="std-edit">${bi(shopUi.stdEdit ? 'check' : 'edit', shopUi.stdEdit ? 'Fertig' : 'Bearbeiten')}</button></div>`;
  if (!secs.length) {
    html += '<p class="x-empty">Noch keine Standard-Artikel. Tippe in der Liste oben auf ☆ bei einem Artikel, um ihn als Standard zu merken.</p>';
  }
  secs.forEach(c => {
    html += `<div class="std-sec"><div class="std-title">${esc(c.title)}${c.note ? ` <span class="std-note">${esc(c.note)}</span>` : ''}</div><div class="std-chips">`;
    c.items.forEach(it => {
      const on = !!onList[norm(it.name)];
      html += shopUi.stdEdit
        ? `<button class="std-tile del" data-action="std-del" data-id="${esc(it.id)}">${stdTileInner(it, false, true)}</button>`
        : `<button class="std-tile${on ? ' on' : ''}" data-action="std-toggle" data-id="${esc(it.id)}" aria-pressed="${on}">${stdTileInner(it, on)}</button>`;
    });
    html += '</div></div>';
  });
  if (shopUi.stdEdit && delN) {
    html += `<button class="btn soft small std-restore" data-action="std-restore">${bi('undo', `${delN} entfernte${delN > 1 ? '' : 'n'} Standard${delN > 1 ? 's' : ''} wiederherstellen`)}</button>`;
  }
  return `${html}</div>`;
}
// Kachel: Hauptname groß, Klammer-Zusatz klein darunter
function stdTileInner(it, on, del) {
  const m = String(it.name).match(/^(.*?)\s*\((.+)\)\s*$/);
  const main = m ? m[1] : it.name;
  let sub = m ? m[2] : '';
  if (it.qty) { sub = it.qty + (sub ? ` · ${sub}` : ''); }
  return `<span class="st-ic">${ico(del ? 'x' : on ? 'check' : 'plus')}</span><span class="st-tx"><b>${esc(main)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
}
export function stdToggle(id) {
  const it = stdFind(id);if (!it) { return; }
  const s = getShop();
  const on = shopCustomByName(s)[norm(it.name)];
  if (on) {
    s.custom = s.custom.filter(c => c.id !== on.id);
    delete s.checked[`c:${on.id}`]; delete s.hidden[`c:${on.id}`];
    toast(`„${it.name}“ von der Liste genommen`);
  } else {
    s.custom.push({ id: uid(), qty: it.qty || '', name: it.name, group: it.group });
    toast(`„${it.name}“ auf der Liste ✓`);
  }
  saveShop(s);renderShop();
}
export function stdDel(id) {
  const st = getStdState();
  const it = stdFind(id);
  st.del[id] = true;delete st.add[id];
  store.set(LS.shopStd, st);renderShop();
  if (it) { toast(`„${it.name}“ aus den Standards entfernt`); }
}
export function stdRestore() {
  const st = getStdState(); st.del = {}; store.set(LS.shopStd, st); renderShop(); toast('Standards wiederhergestellt');
}
export function stdRemember(key) {
  const it = findShopItem(key);if (!it || !it.custom) { return; }
  const st = getStdState();
  const id = slug(it.name);
  const g = groupOf(it.group) ? it.group : 'vorrat';
  if (!id) { return; }
  delete st.del[id];
  st.add[id] = { name: it.name, qty: '', group: g, section: groupOf(g).label };
  store.set(LS.shopStd, st);renderShop();
  toast(`„${it.name}“ als Standard gemerkt ★`);
}
export function stdAddMany(list) {
  // aus dem Import: [{name, qty, group, section}]
  const st = getStdState();

  let n = 0;
  list.forEach(c => { c.items.forEach(it => { delete st.del[it.id]; st.add[it.id] = { name: it.name, qty: it.qty || '', group: it.group, section: it.section }; n++; }); });
  if (n) { store.set(LS.shopStd, st); }
  return n;
}
export function stdExport() {
  const secs = stdSections();
  return secs.length ? { sections: secs.map(c => {
    const o = { title: c.title, group: c.group };
    if (c.note) { o.note = c.note; }
    o.items = c.items.map(it => it.qty ? { name: it.name, qty: it.qty } : it.name);
    return o;
  }) } : null;
}

function shopText() {
  const shop = getShop();
  const items = buildShopping(shop);
  const lines = [`🛒 *Einkaufsliste* – ${daysDesc(shop)}`];
  shoppingWarnings(selectedDates(shop)).forEach(w => lines.push(`⚠️ ${w.message}`));
  let count = 0;
  ALL_GROUPS.forEach(g => {
    const list = items.filter(x => x.group === g.key && !x.done && !x.hidden).sort(byShopSort);
    if (!list.length) { return; }
    lines.push('');
    lines.push(`${g.emoji} *${g.label}*`);
    list.forEach(x => { lines.push(`• ${x.text}`); count++; });
  });
  return count ? lines.join('\n') : '';
}
function findShopItem(key) {
  const items = buildShopping(getShop());
  for (let i = 0; i < items.length; i++) { if (items[i].key === key) { return items[i]; } }
  return null;
}

export function shopCheck(key) {
  const s = getShop();
  if (s.checked[key]) { delete s.checked[key]; } else { s.checked[key] = true; }
  saveShop(s); renderShop();
}
export function shopHide(key) {
  const it = findShopItem(key);
  const s = getShop();
  s.hidden[key] = true;delete s.checked[key];
  saveShop(s);renderShop();
  toast(`„${it ? it.name : 'Artikel'}“ ausgeblendet – unten unter „Bereits vorhanden“ wiederherstellbar`);
}
export function shopRestore(key) {
  const it = findShopItem(key);
  const s = getShop();
  delete s.hidden[key];
  saveShop(s);renderShop();
  toast(`„${it ? it.name : 'Artikel'}“ ist wieder auf der Liste`);
}
// Eine rein vergangene Auswahl würde getShop() sofort als abgeschlossene Liste archivieren.
function applyShopSelection(shop, dates) {
  const today = todayISO();
  if (dates.length && dates.every(date => date < today)) {
    toast('Bitte auch heute oder einen künftigen Tag auswählen.');
    return;
  }
  shop.dates = dates;
  saveShop(shop);
  renderShop();
}
export function shopDay(iso) {
  const s = getShop();
  applyShopSelection(s, s.dates.includes(iso) ? s.dates.filter(date => date !== iso) : s.dates.concat(iso));
}
export function shopQuick(qkey) {
  const q = SHOP_QUICK.find(x => x.key === qkey);
  if (q) { applyShopSelection(getShop(), quickDates(q, shopViewWeek())); }
}
export function shopForWeek(key) {
  const dates = weekDates(key, ALL_DAYS);
  if (dates[6] < todayISO()) { toast('Diese Einkaufswoche ist schon vorbei.'); return false; }
  const s = getShop();
  s.dates = dates;
  clearTimeout(shopUi.resetTimer);
  shopUi.resetArmed = false;
  shopUi.week = key;
  shopUi.pane = 'meals';
  saveShop(s);
  return true;
}
export function shopAdd() {
  const input = $('#shopInput');
  const text = input ? input.value.trim() : '';
  if (!text) { toast('Bitte zuerst einen Artikel eingeben.'); if (input) { input.focus(); } return; }
  const g = $('#shopGroup') ? $('#shopGroup').value : 'auto';
  const pq = parseQtyName(text);
  const s = getShop();
  s.custom.push({ id: uid(), qty: pq.qty, name: pq.name, group: g === 'auto' ? classifyExtra(pq.name) : g });
  saveShop(s);
  input.value = '';
  renderShop();
  toast(`„${text}“ hinzugefügt`);
}
export function shopReset() {
  if (!shopUi.resetArmed) {
    shopUi.resetArmed = true; renderShop();
    clearTimeout(shopUi.resetTimer);
    shopUi.resetTimer = setTimeout(() => { shopUi.resetArmed = false; if (state.view === 'shop') { renderShop(); } }, 4000);
    return;
  }
  clearTimeout(shopUi.resetTimer); shopUi.resetArmed = false;
  try { archiveShop(getShop(), 'zurückgesetzt'); } catch (e) { /* egal */ }
  saveShop(defaultShop());
  shopUi.hiddenOpen = false;
  renderShop();
  toast('Liste zurückgesetzt und im Archiv gespeichert – bereit für die nächste Woche');
}
export function shopCopy() {
  const text = shopText();
  if (!text) { toast('Nichts mehr offen – alles erledigt oder ausgeblendet 🎉'); return; }
  copyText(text, 'Einkaufsliste kopiert – jetzt in WhatsApp einfügen ✓', 'Einkaufsliste kopieren');
}

/* ---------- Artikel bearbeiten (Menge/Einheit, Name, Kategorie) ---------- */
export function openShopEdit(key) {
  const it = findShopItem(key);
  if (!it) { toast('Artikel nicht gefunden'); return; }
  shopUi.editKey = key;
  $('#seQty').value = it.pre || it.post || '';
  $('#seName').value = it.name;
  $('#seGroup').innerHTML = ALL_GROUPS.map(g => `<option value="${g.key}"${g.key === it.group ? ' selected' : ''}>${esc(g.label)}</option>`).join('');
  $('#seCalc').textContent = it.custom
    ? 'Eigener Artikel'
    : `Aus dem Wochenplan berechnet: ${itemText(it.calc)}${it.uses.length ? ` (${it.uses.join(', ')})` : ''}`;
  $('#seRestoreWrap').style.display = (!it.custom && it.edited) ? '' : 'none';
  $('#shopModal').hidden = false;
}
export function closeShopEdit() {
  $('#shopModal').hidden = true; shopUi.editKey = null;
  try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ }
}
export function saveShopEdit() {
  const key = shopUi.editKey;if (!key) { return; }
  const qty = $('#seQty').value.replace(/\s+/g, ' ').trim();
  const name = $('#seName').value.replace(/\s+/g, ' ').trim();
  const group = $('#seGroup').value;
  if (!name) { toast('Bitte einen Namen eingeben.'); try { $('#seName').focus(); } catch (e) { /* egal */ } return; }
  const s = getShop();
  const before = findShopItem(key);
  if (before && before.group !== group && groupOf(group)) {
    // Kategorie korrigiert → für dieses Wort merken (alle Geräte)
    const st = getStdState(); st.cat[norm(name)] = group; store.set(LS.shopStd, st);
  }
  if (key.indexOf('c:') === 0) {
    const id = key.slice(2);
    s.custom.forEach(c => { if (c.id === id) { c.qty = qty; c.name = name; c.group = group; } });
  } else {
    const it = findShopItem(key);
    const calcQty = it ? (it.calc.pre || it.calc.post) : '';
    if (it && qty === calcQty && name === it.calc.name && group === it.calc.group) { delete s.edits[key]; }
    else { s.edits[key] = { qty, name, group }; }
  }
  saveShop(s);closeShopEdit();renderShop();
  toast('Gespeichert ✓');
}
export function restoreShopEdit() {
  const key = shopUi.editKey; if (!key) { return; }
  const s = getShop(); delete s.edits[key];
  saveShop(s); closeShopEdit(); renderShop();
  toast('Wieder wie berechnet');
}

/* ---------- Kopieren: Zwischenablage, sonst Fenster zum Markieren ---------- */
export async function copyText(text, okMsg, title) {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch (e) {
    showCopyModal(title, text, 'Automatisches Kopieren geht hier nicht. Tippe auf „Alles markieren“ und danach im Menü auf „Kopieren“.');
  }
}
export function showCopyModal(title, text, hint) {
  $('#modalTitle').textContent = title;
  $('#modalHint').textContent = hint || '';
  $('#modalText').value = text;
  $('#modal').hidden = false;
}
export function modalSelect() {
  const ta = $('#modalText');
  ta.focus();
  try { ta.setSelectionRange(0, ta.value.length); } catch (e) { ta.select(); }
  navigator.clipboard.writeText(ta.value).then(() => toast('Kopiert ✓'), () => { /* markiert – Kopieren übers Menü */ });
}
export function closeModal() { $('#modal').hidden = true; }

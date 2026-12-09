/* Küchen-App · planner.js – Wochen planen, Rezept-Editor, Import/Export, Verlauf, Papierkorb, Sicherung */
import { $, DAYS, LS, SLOTS, dishIcon, esc, fmtDayLong, fmtShort, hasOwn, hash, ico, isArray, isoDate, isoWeek, norm, pad, parseISO, slug, store, toast, todayISO, uid } from './util.js';
import { archivedCount, catClass, catLabel, currentWeekKey, dateOf, dayIdxOf, effectiveWeek, fileSlot, getFavs, getMyRecipes, getPlans, mondayOfKey, normIngredient, normalizeRecipe, normalizeWeek, rebuildRecipes, recipeCount, recipeList, setSlot, setSlotByDate, shiftWeekKey, state, weekCount, weekKeyOf, weekNum, weekRelText } from './state.js';
import { bi, emptyPlanHTML, planStatusText, weekNavHTML } from './views.js';
import { closeCook, openCook, servingsText } from './cook.js';
import { RX_LEFTOVER, archAdd, archiveSync, classifyExtra, getArch, getShop, groupOf, parseQtyName, parseStdSections, saveShop, shopCustomByName, showCopyModal, stdAddMany, stdExport } from './shopping.js';
import { closeTimerPanel, nativeBridge, nativePost, swStatusText } from './timers.js';
import { getEvents, renderEventsEverywhere, saveEvents, weekRangeText } from './calendar.js';
import { applySync, closeSyncSettings, deviceName, flattenSync, getSyncCfg, scheduleSync, sync, syncCollect, syncErrorText, syncRpc, unflattenSync } from './sync.js';
import { renderAll } from './app.js';

/* =========================================================
   Ansicht: Wochenplan bearbeiten + Export
   ========================================================= */
export function byTitle(a, b) { return a.title < b.title ? -1 : a.title > b.title ? 1 : 0; }
function cleanRecipe(r) {
  const o = { id: r.id, title: r.title, category: r.category, prepTime: r.prepTime };
  let k;
  for (k in r) {
    if (hasOwn(r, k) && !hasOwn(o, k) && k !== 'ingredients' && k !== 'steps' && k.charAt(0) !== '_') { o[k] = r[k]; }
  }
  o.ingredients = r.ingredients.map(i => {
    const x = { amount: i.amount, unit: i.unit, name: i.name };
    if (i.note) { x.note = i.note; }
    if (i.shop === false) { x.shop = false; }
    if (i.aisle) { x.aisle = i.aisle; }
    return x;
  });
  o.steps = r.steps.slice();
  return o;
}
function buildExport() {
  const keys = {};
  const fw = (state.plan && state.plan.weeks) || {};
  const up = getPlans();
  const weeks = {};
  const ordered = [];
  const seen = {};
  Object.keys(fw).forEach(k => { keys[k] = 1; });
  Object.keys(up).forEach(k => { keys[k] = 1; });
  Object.keys(keys).sort().forEach(k => {
    const w = effectiveWeek(k);
    const o = {};
    let any = false;
    DAYS.forEach((d, i) => {
      o[d.key] = { lunch: w[i].lunch, dinner: w[i].dinner };
      [w[i].lunch, w[i].dinner].forEach(id => {
        if (!id) { return; }
        any = true;
        if (state.recipes[id] && !seen[id]) { seen[id] = true; ordered.push(state.recipes[id]); }
      });
    });
    if (any) { weeks[k] = o; }
  });
  recipeList().forEach(r => {
    if (seen[r.id]) { return; }
    if (state.exportArchive || state.currentIds[r.id] || state.myIds[r.id]) { seen[r.id] = true; ordered.push(r); }
  });
  const out = { updated: todayISO(), weeks, recipes: ordered.map(cleanRecipe) };
  const std = stdExport();
  if (std) { out.shopStandard = std; }
  return out;
}
export function exportText() { return JSON.stringify(buildExport(), null, 2); }
export function updateExportPreview() { const ta = $('#exportText'); if (ta) { ta.value = exportText(); } }

/* =========================================================
   Wochen planen (Unterseite des Wochenplans), Rezeptauswahl, Einplanen, Import/Export
   ========================================================= */
export const planUi = { armed: null, armTimer: null, delArmed: null, delTimer: null };
function planWeekKey() { return shiftWeekKey(currentWeekKey(), state.planWeekOffset || 0); }
function armPlan(what) {
  planUi.armed = what; clearTimeout(planUi.armTimer);
  planUi.armTimer = setTimeout(() => { planUi.armed = null; if (state.view === 'edit') { renderEdit(); } }, 4000);
  renderEdit();
}
export function planCopyPrev(key, direct) {
  if (!direct && weekCount(key).planned && planUi.armed !== 'copy') { armPlan('copy'); return; }
  planUi.armed = null;
  const prev = effectiveWeek(shiftWeekKey(key, -1));
  let n = 0;
  prev.forEach(w => { if (w.lunch) { n++; } if (w.dinner) { n++; } });
  if (!n) { toast('Die Vorwoche ist leer – nichts zu übernehmen.'); renderAll(); return; }
  DAYS.forEach((d, i) => { SLOTS.forEach(s => { setSlot(key, d.key, s[0], prev[i][s[0]]); }); });
  renderAll();
  toast(`${n} Gerichte aus der Vorwoche übernommen`);
}
export function planClear(key) {
  if (planUi.armed !== 'clear') { armPlan('clear'); return; }
  planUi.armed = null;
  DAYS.forEach(d => { SLOTS.forEach(s => { setSlot(key, d.key, s[0], null); }); });
  renderAll(); toast(`KW ${weekNum(key)} geleert`);
}
export function planRevert(key) {
  const all = getPlans(); delete all[key]; store.set(LS.plans, all);
  renderAll(); toast(`KW ${weekNum(key)} wieder wie in plan.json`);
}
export function planSuggest(key) {
  const week = effectiveWeek(key);
  const used = {};
  const prevUsed = {};
  let list = recipeList();
  let n = 0;
  week.forEach(w => { if (w.lunch) { used[w.lunch] = 1; } if (w.dinner) { used[w.dinner] = 1; } });
  effectiveWeek(shiftWeekKey(key, -1)).forEach(w => { if (w.lunch) { prevUsed[w.lunch] = 1; } if (w.dinner) { prevUsed[w.dinner] = 1; } });
  // Rezepte, die nur Reste verwerten, nicht zufällig einplanen
  list = list.filter(r => !r.ingredients.some(g => RX_LEFTOVER.test(norm(`${g.name} ${g.note || ''}`))));
  DAYS.forEach((d, i) => {
    SLOTS.forEach(s => {
      if (week[i][s[0]]) { return; }
      const want = s[0] === 'lunch' ? 'mittag' : 'abend';

      const tries = [
        r => r.category === want && !used[r.id] && !prevUsed[r.id],
        r => r.category === want && !used[r.id],
        r => !used[r.id],
        () => true
      ];

      let pool = [];
      for (let t = 0; t < tries.length && !pool.length; t++) { pool = list.filter(tries[t]); }
      if (!pool.length) { return; }
      const r = pool[Math.floor(Math.random() * pool.length)];
      used[r.id] = 1;setSlot(key, d.key, s[0], r.id);n++;
    });
  });
  renderAll();
  toast(n ? `${n} freie Mahlzeiten mit Vorschlägen gefüllt – antippen zum Ändern` : 'Alle Mahlzeiten sind schon geplant.');
}

function planCellHTML(key, i, slot, id, changed) {
  const iso = isoDate(dateOf(key, i));
  const r = id && state.recipes[id];
  return `<button class="plan-cell ${slot}${id ? '' : ' empty'}" data-action="pick" data-date="${iso}" data-slot="${slot}" data-label="${slot === 'lunch' ? 'Mittag' : 'Abend'}"><span class="bi start"><span class="pc-dish">${ico(r ? dishIcon(r.title) : 'plus')}</span><span class="pc-text"><b>${r ? esc(r.title) : (id ? 'Rezept fehlt' : 'Gericht wählen')}</b>${r ? `<small>${[r.prepTime ? `${r.prepTime} Min.` : '', servingsText(r)].filter(Boolean).join(' · ')}</small>` : ''}</span></span></button>`;
}

export function renderEdit() {
  const el = $('#view-edit');
  if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
  const key = planWeekKey();
  const week = effectiveWeek(key);
  const today = todayISO();
  const cnt = weekCount(key);
  const hasFileWeek = !!(state.plan && state.plan.weeks && state.plan.weeks[key]);
  let rows = `<div class="pg-row pg-head"><div class="pg-day"></div><div class="pg-h">${ico('sun')}Mittag</div><div class="pg-h">${ico('moon')}Abend</div></div>`;
  week.forEach((w, i) => {
    const iso = isoDate(w.date);
    rows += `<div class="pg-row${iso === today ? ' is-today' : ''}${iso < today ? ' is-past' : ''}"><div class="pg-day"><b>${DAYS[i].long}</b><small>${fmtShort(w.date)}${iso === today ? ' · heute' : ''}</small></div>${planCellHTML(key, i, 'lunch', w.lunch, w.changed.lunch)}${planCellHTML(key, i, 'dinner', w.dinner, w.changed.dinner)}</div>`;
  });
  el.innerHTML =
    `<div class="edit-layout"><div class="edit-main"><div class="card plan-head"><div class="ph-title"><button class="btn soft small ph-back" data-action="view" data-view="week">${bi('chevL', 'Wochenplan')}</button><h2>Wochen planen</h2><p class="muted">${cnt.planned} von 14 Mahlzeiten geplant${cnt.changed && hasFileWeek ? ` · ${cnt.changed} angepasst gegenüber plan.json` : ''}</p></div>${weekNavHTML('plan-w', key, '')}<div class="plan-tools"><button class="btn ${planUi.armed === 'copy' ? 'danger confirm' : 'soft'}" data-action="plan-copy" data-week="${key}">${bi('copy', planUi.armed === 'copy' ? 'Plan wirklich überschreiben?' : 'Vorwoche übernehmen')}</button><button class="btn soft" data-action="plan-suggest" data-week="${key}">${bi('star', 'Vorschlag füllen')}</button><button class="btn ${planUi.armed === 'clear' ? 'danger confirm' : 'soft'}" data-action="plan-clear" data-week="${key}">${bi('trash', planUi.armed === 'clear' ? 'Wirklich leeren?' : 'Woche leeren')}</button>${cnt.changed && hasFileWeek ? `<button class="btn soft" data-action="plan-revert" data-week="${key}">${bi('undo', 'Wie in plan.json')}</button>` : ''}</div></div><div class="card plan-grid">${rows}</div><p class="plan-status">Tippe auf eine Mahlzeit, um ein Gericht auszuwählen. Geplante Wochen werden auf allen Geräten abgeglichen. Rezepte und Pläne importieren oder sichern: ⚙ Einstellungen → Import &amp; Export.</p></div></div>`;
}

/* ---------- Import & Export (eigenes Fenster, aus den Einstellungen) ---------- */
export function renderIO() {
  const prevImp = $('#impText');
  const impVal = prevImp ? prevImp.value : '';
  const key = planWeekKey();
  const mine = getMyRecipes();
  const mineIds = Object.keys(mine).sort((a, b) => (mine[a].title || '') < (mine[b].title || '') ? -1 : 1);
  const arch = archivedCount();
  $('#ioBody').innerHTML =
    `<div class="io-cols"><div class="card import-card"><h2>Importieren</h2><p class="muted">Neue Rezepte und Wochenpläne als JSON einfügen oder als Datei wählen – im Format von <code>plan.json</code> (<code>recipes</code>, <code>weeks</code> oder <code>weekPlan</code>). Ein <code>weekPlan</code> ohne Woche landet in KW ${weekNum(key)}. Einkauf: <code>shopCustom</code> setzt Artikel direkt auf die Liste, <code>shopStandard</code> ergänzt den Standard-Einkauf.</p><textarea id="impText" spellcheck="false" placeholder='{ "recipes": [ … ], "weeks": { "2026-W51": { "monday": { "lunch": "…", "dinner": "…" } } } }'></textarea><div class="btn-row"><button class="btn primary" data-action="import-run">${bi('download', 'Importieren')}</button><label class="btn soft file-btn">${bi('copy', 'Datei wählen')}<input type="file" id="impFile" accept=".json,application/json,text/plain"></label></div>${mineIds.length ? `<div class="my-recipes"><h3>Eigene / importierte Rezepte (${mineIds.length})</h3><ul>${mineIds.map(id => {
      const armed = planUi.delArmed === id;
      return `<li><span>${esc(mine[id].title || id)}</span><button class="btn small ${armed ? 'danger confirm' : 'soft'}" data-action="myrec-del" data-id="${esc(id)}">${bi('trash', armed ? 'Löschen?' : '')}</button></li>`;
    }).join('')}</ul></div>` : ''}</div><div class="card export"><h2>Exportieren</h2><p class="muted">Alle Wochen, Rezepte und der Standard-Einkauf im <code>plan.json</code>-Format – zum Sichern oder um den Stand dauerhaft ins GitHub-Repository zu übernehmen.</p><label class="check-row"><input type="checkbox" id="exportArchive"${state.exportArchive ? ' checked' : ''}>Archiv-Rezepte mit exportieren${arch ? ` (${arch})` : ''}</label><div class="btn-row"><button class="btn primary" data-action="export-copy">${bi('copy', 'JSON kopieren')}</button><button class="btn soft" data-action="export-download">${bi('download', 'Herunterladen')}</button></div><details class="json-preview"><summary>JSON-Vorschau anzeigen</summary><textarea id="exportText" readonly spellcheck="false"></textarea></details><div class="io-backup"><h3>Komplett-Sicherung</h3><p class="muted">Alles in einer Datei: Termine, Einkauf, Pläne, eigene Rezepte, Standards, Favoriten und das Einkaufs-Archiv. Zum Einspielen die Datei oben bei „Importieren“ wählen.</p><button class="btn primary" data-action="backup-download">${bi('download', 'Sicherung herunterladen')}</button></div>${archiveInfoHTML()}<div class="info-box"><div><b>Quelle:</b> ${esc(planStatusText() || 'kein Plan geladen')}</div><div><b>Rezeptbuch:</b> ${recipeCount()} Rezepte (${mineIds.length} eigene, ${arch} im Archiv)</div><div><b>Offline-Start:</b> ${esc(swStatusText())}</div></div></div></div></div>`;
  if (impVal) { $('#impText').value = impVal; }
  updateExportPreview();
}
function archiveInfoHTML() {
  const l = getArch().list;
  if (!l.length) { return '<div class="io-arch"><h3>Einkaufs-Archiv</h3><p class="muted">Noch leer. Jede Liste landet hier, sobald ihr sie zurücksetzt; eure Gemini-Listen lassen sich mit <code>shopArchive</code> importieren.</p></div>'; }
  return `<div class="io-arch"><h3>Einkaufs-Archiv · ${l.length} Listen</h3><ul>${l.slice(0, 12).map(e => `<li><b>${esc(fmtShort(parseISO(e.datum)))} ${e.datum.slice(0, 4)}</b> · ${esc(e.quelle === 'app' ? 'App' : e.quelle === 'gemini' ? 'Gemini' : e.quelle)} · ${(e.artikel || []).length} Artikel${e.titel ? ` · ${esc(e.titel)}` : ''}</li>`).join('')}</ul>${l.length > 12 ? `<p class="muted">… und ${l.length - 12} ältere.</p>` : ''}</div>`;
}
export function openIO() {
  if (!$('#syncModal').hidden) { closeSyncSettings(); }
  closeTimerPanel();
  renderIO();
  $('#ioModal').hidden = false;
  $('#ioModal .modal-card').scrollTop = 0;
}
export function closeIO() { $('#ioModal').hidden = true; try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ } }

/* ---------- Rezept-Editor: neue Rezepte und Änderungen an bestehenden (als eigene Fassung, synchronisiert) ---------- */
const recUi = { id: null, armed: false, timer: null };
function ingLine(i) {
  const amt = i.amount == null ? '' : String(Math.round(i.amount * 100) / 100).replace('.', ',');
  return (amt ? `${amt} ` : '') + (i.unit ? `${i.unit} ` : '') + i.name + (i.note ? ` (${i.note})` : '');
}
function parseIngLine(line) {
  let t = line.replace(/^\s*[-•*]\s*/, '').trim();
  let note = '';
  const m = t.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  if (m && m[1]) { t = m[1]; note = m[2]; }
  const i = normIngredient(t);
  return { amount: i.amount, unit: i.unit, name: i.name, note };
}
function isFileRecipe(id) { return !!((state.plan && state.plan.recipes || []).some(r => r.id === id) || (state.archive && state.archive[id])); }
export function openRecEditor(id) {
  const r = id ? state.recipes[id] : null;
  recUi.id = r ? r.id : null; recUi.armed = false;
  $('#reHead').textContent = r ? 'Rezept bearbeiten' : 'Neues Rezept';
  $('#reHint').textContent = r && isFileRecipe(r.id) && !state.myIds[r.id] ? 'Deine Änderungen werden als eigene Fassung gespeichert und auf allen Geräten verwendet; das Original bleibt erhalten.' : '';
  $('#reTitle').value = r ? r.title : '';
  $('#reCat').value = r ? (r.category === 'mittag' || r.category === 'abend' ? r.category : 'sonstiges') : 'abend';
  $('#reTime').value = r && r.prepTime ? r.prepTime : '';
  $('#reServ').value = r && r.servings ? r.servings : 2;
  $('#reIng').value = r ? r.ingredients.map(ingLine).join('\n') : '';
  $('#reSteps').value = r ? r.steps.join('\n') : '';
  renderRecDel();
  closeTimerPanel();
  $('#recModal').hidden = false;
  $('#recModal .modal-card').scrollTop = 0;
}
function renderRecDel() {
  const b = $('#reDelBtn');
  const id = recUi.id;
  const own = id && state.myIds[id];
  b.parentNode.style.display = own ? '' : 'none';
  if (!own) { return; }
  const orig = isFileRecipe(id);
  b.className = `btn danger${recUi.armed ? ' confirm' : ''}`;
  b.innerHTML = bi(orig ? 'undo' : 'trash', recUi.armed ? 'Wirklich?' : orig ? 'Original wiederherstellen' : 'Löschen');
}
export function closeRecEditor() { $('#recModal').hidden = true; clearTimeout(recUi.timer); recUi.armed = false; }
export function saveRecEditor() {
  const title = $('#reTitle').value.replace(/\s+/g, ' ').trim();
  if (!title) { toast('Bitte einen Titel eingeben.'); return; }
  const ings = $('#reIng').value.split('\n').map(l => l.trim()).filter(Boolean).map(parseIngLine).filter(i => i.name);
  const steps = $('#reSteps').value.split('\n').map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  if (!ings.length) { toast('Bitte mindestens eine Zutat eintragen.'); return; }
  let id = recUi.id;
  if (!id) {
    const base = slug(title) || 'rezept';
    let n = 2;
    id = base;
    while (state.recipes[id]) { id = `${base}-${n++}`; }
  }
  const r = normalizeRecipe({ id, title, category: $('#reCat').value, prepTime: +$('#reTime').value || 0, servings: +$('#reServ').value || 0, ingredients: ings, steps });
  const mine = getMyRecipes(); mine[id] = cleanRecipe(r); mine[id].edited = todayISO();
  store.set(LS.myRecipes, mine); rebuildRecipes();
  closeRecEditor(); renderAll();
  if (state.cookId === id) { openCook(id); }
  toast(`„${title}“ gespeichert ✓`);
}
export function deleteRecEditor() {
  const id = recUi.id;if (!id || !state.myIds[id]) { return; }
  if (!recUi.armed) { recUi.armed = true; renderRecDel(); clearTimeout(recUi.timer); recUi.timer = setTimeout(() => { recUi.armed = false; renderRecDel(); }, 4000); return; }
  const mine = getMyRecipes();
  const orig = isFileRecipe(id);
  const title = mine[id] && mine[id].title;
  trashPut('recipe', mine[id]);delete mine[id];store.set(LS.myRecipes, mine);rebuildRecipes();
  closeRecEditor();renderAll();
  if (state.cookId === id) { if (state.recipes[id]) { openCook(id); } else { closeCook(); } }
  toast(orig ? `Original von „${title}“ wiederhergestellt` : `„${title}“ gelöscht – 30 Tage im Papierkorb`);
}

/* ---------- Papierkorb (30 Tage, synchronisiert) ---------- */
const TRASH_DAYS = 30;
export function getTrash() {
  const t = store.get(LS.trash, null);
  const out = {};
  const cut = Date.now() - TRASH_DAYS * 864e5;
  if (!t || typeof t !== 'object' || isArray(t)) { return out; }
  Object.keys(t).forEach(k => { if (t[k] && t[k].ts > cut && t[k].item) { out[k] = t[k]; } });
  return out;
}
export function trashPut(kind, item) {
  if (!item || !item.id) { return; }
  const t = getTrash(); t[`${kind}:${item.id}`] = { kind, item, ts: Date.now() };
  store.set(LS.trash, t);
}
export function trashRestore(k) {
  const t = getTrash();
  const e = t[k];
  if (!e) { return; }
  if (e.kind === 'event') { saveEvents(getEvents().filter(x => x.id !== e.item.id).concat([e.item])); renderEventsEverywhere(); }
  else if (e.kind === 'recipe') { const mine = getMyRecipes(); mine[e.item.id] = e.item; store.set(LS.myRecipes, mine); rebuildRecipes(); renderAll(); }
  delete t[k];store.set(LS.trash, t);
  toast(`„${e.item.title || 'Eintrag'}“ wiederhergestellt ✓`);
  renderHist();
}
function trashLabel(e) {
  if (e.kind === 'event') { return `Termin · ${e.item.title || ''}${e.item.date ? ` (${fmtShort(parseISO(e.item.date))})` : ''}`; }
  if (e.kind === 'recipe') { return `Rezept · ${e.item.title || e.item.id}`; }
  return e.kind;
}

/* ---------- Verlauf (Supabase, 90 Tage) & Papierkorb im eigenen Fenster ---------- */
export const histUi = { mode: 'hist', list: null, loading: false, err: '', armed: null, armTimer: null };
export function openHist(mode) {
  if (!$('#syncModal').hidden) { closeSyncSettings(); }
  histUi.mode = mode; histUi.armed = null; histUi.err = '';
  $('#histModal').hidden = false;
  if (mode === 'hist') { loadHist(); } else { renderHist(); }
}
export function closeHist() { $('#histModal').hidden = true; }
export function loadHist() {
  const cfg = getSyncCfg();
  histUi.list = null; histUi.err = cfg ? '' : 'Der Verlauf liegt in Supabase – dafür muss der Geräte-Sync eingerichtet sein.';
  renderHist();
  if (!cfg) { return; }
  histUi.loading = true;
  syncRpc(cfg, 'kueche_verlauf_list', null, (err, status, text, list) => {
    histUi.loading = false;
    if (err || status !== 200 || !isArray(list)) { histUi.err = status ? syncErrorText(err, status, text) : 'Keine Verbindung – der Verlauf braucht Internet.'; }
    else { histUi.list = list; }
    renderHist();
  });
}
function fmtStamp(ts) {
  const d = new Date(ts);
  if (isNaN(d.getTime())) { return String(ts); }
  return `${DAYS[(d.getDay() + 6) % 7].short}, ${fmtShort(d)} · ${pad(d.getHours())}:${pad(d.getMinutes())} Uhr`;
}
export function renderHist() {
  const el = $('#hsBody');
  if (!el || $('#histModal').hidden) { return; }
  $('#hsHead').textContent = histUi.mode === 'hist' ? 'Verlauf' : 'Papierkorb';
  const tabs = `<div class="seg hs-tabs"><button class="${histUi.mode === 'hist' ? 'active' : ''}" data-action="hist-mode" data-m="hist">Verlauf (90 Tage)</button><button class="${histUi.mode === 'trash' ? 'active' : ''}" data-action="hist-mode" data-m="trash">Papierkorb (30 Tage)</button></div>`;
  let html = tabs;
  if (histUi.mode === 'hist') {
    html += '<p class="muted hs-intro">Vor jeder Änderung sichert die Datenbank den alten Stand, höchstens einmal pro Stunde. Wiederherstellen setzt Termine, Einkaufsliste, Pläne, eigene Rezepte und Standards auf allen Geräten auf diesen Stand zurück; der aktuelle Stand wird vorher selbst gesichert.</p>';
    if (histUi.err) { html += `<p class="hs-empty">${esc(histUi.err)}</p>`; }
    else if (histUi.loading || !histUi.list) { html += '<p class="hs-empty">Lade Verlauf …</p>'; }
    else if (!histUi.list.length) { html += '<p class="hs-empty">Noch keine früheren Stände – der erste entsteht bei der nächsten Änderung.</p>'; }
    else {
      html += `<ul class="hs-list">${histUi.list.map(v => {
const armed = histUi.armed === v.id;
return `<li><div><b>${esc(fmtStamp(v.ts))}</b><small>${v.termine} Termine · ${v.wochen} Wochenpläne · ${v.rezepte} eigene Rezepte · ${v.artikel} zusätzliche Artikel</small></div><button class="btn small ${armed ? 'danger confirm' : 'soft'}" data-action="hist-restore" data-id="${v.id}">${bi('undo', armed ? 'Wirklich?' : 'Wiederherstellen')}</button></li>`;
}).join('')}</ul>`;
    }
  } else {
    const t = getTrash();
    const keys = Object.keys(t).sort((a, b) => t[b].ts - t[a].ts);
    html += '<p class="muted hs-intro">Gelöschte Termine und eigene Rezepte bleiben 30 Tage hier und lassen sich zurückholen – auf allen Geräten.</p>';
    html += keys.length ? `<ul class="hs-list">${keys.map(k => {
const e = t[k];
const left = Math.max(1, TRASH_DAYS - Math.floor((Date.now() - e.ts) / 864e5));
return `<li><div><b>${esc(trashLabel(e))}</b><small>gelöscht ${esc(fmtStamp(e.ts))} · noch ${left} Tage</small></div><button class="btn small soft" data-action="trash-restore" data-k="${esc(k)}">${bi('undo', 'Zurückholen')}</button></li>`;
}).join('')}</ul>` : '<p class="hs-empty">Der Papierkorb ist leer.</p>';
  }
  el.innerHTML = html;
}
export function restoreSnapshot(id) {
  const cfg = getSyncCfg();
  if (!cfg) { return; }
  if (histUi.armed !== id) {
    histUi.armed = id; renderHist();
    clearTimeout(histUi.armTimer); histUi.armTimer = setTimeout(() => { histUi.armed = null; renderHist(); }, 4000);
    return;
  }
  histUi.armed = null; clearTimeout(histUi.armTimer);
  if (sync.busy) { toast('Gerade läuft ein Abgleich – bitte gleich nochmal tippen.'); return; }
  sync.busy = true;
  toast('Stelle wieder her …');
  function stop(msg) { sync.busy = false; if (msg) { toast(msg, 6000); } renderHist(); }
  syncRpc(cfg, 'kueche_snapshot', null, (e0, s0) => {
    if (e0 || s0 !== 200) { stop('Keine Verbindung – bitte später nochmal.'); return; }
    syncRpc(cfg, 'kueche_verlauf_get', { p_id: id }, (e1, s1, t1, data) => {
      if (e1 || s1 !== 200 || !data || typeof data !== 'object') { stop('Dieser Stand konnte nicht geladen werden.'); return; }
      const oldBase = store.get(LS.syncBase, null);
      const flat = flattenSync(data);
      applySync(flat);store.set(LS.syncBase, flat);
      const payload = unflattenSync(flat);payload.v = 1;payload.updatedAt = new Date().toISOString();payload.device = deviceName();
      syncRpc(cfg, 'kueche_put', { p_data: payload }, (e2, s2) => {
        if (e2 || s2 !== 200) {
          if (oldBase) { store.set(LS.syncBase, oldBase); }   // lokal wiederhergestellt → wird beim nächsten Abgleich hochgeladen
          stop('Auf diesem Gerät wiederhergestellt – die anderen Geräte folgen, sobald wieder Verbindung besteht.'); scheduleSync(); return;
        }
        stop(`Stand vom ${fmtStamp(findHistTs(id))} wiederhergestellt ✓ – die anderen Geräte übernehmen ihn beim nächsten Abgleich.`);
        closeHist();
      });
    });
  });
}
function findHistTs(id) { const l = histUi.list || []; for (let i = 0; i < l.length; i++) { if (l[i].id === id) { return l[i].ts; } } return ''; }

/* ---------- Komplett-Sicherung als Datei ---------- */
function backupData() {
  return { kind: 'kueche-backup', v: 1, created: new Date().toISOString(), device: deviceName(), data: syncCollect(), archive: getArch().list };
}
function downloadText(name, text) {
  if (nativeBridge) { nativePost({ type: 'share', name, text }); return; }
  const a = document.createElement('a');
  if (!('download' in a) || !window.Blob || !window.URL || !URL.createObjectURL) {
    showCopyModal(name, text, 'Herunterladen geht in diesem Browser nicht. Tippe auf „Alles markieren“ und kopiere den Text.');
    return;
  }
  const blob = new Blob([text], { type: 'application/json' });
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); if (a.parentNode) { a.parentNode.removeChild(a); } }, 1500);
}
export function downloadBackup() {
  downloadText(`kuechenplan-sicherung-${todayISO()}.json`, JSON.stringify(backupData(), null, 1));
  toast('Sicherung gespeichert – am besten an einem sicheren Ort ablegen (z. B. iCloud Drive).', 6000);
}
function restoreBackup(raw) {
  if (!raw.data || typeof raw.data !== 'object') { toast('Die Sicherung ist unvollständig.', 5000); return false; }
  const flat = flattenSync(raw.data);
  applySync(flat);           // ersetzt den Stand auf diesem Gerät …
  scheduleSync();            // … und der Abgleich bringt ihn auf alle Geräte
  const n = isArray(raw.archive) ? archAdd(raw.archive) : 0;
  if (n) { scheduleArchSync(); }
  renderIO();
  toast(`Sicherung vom ${fmtStamp(raw.created)} eingespielt ✓${n ? ` · ${n} Listen ins Archiv` : ''}`, 6000);
  return true;
}
function scheduleArchSync() { const c = getSyncCfg(); if (c) { setTimeout(() => { archiveSync(c, true); }, 500); } }

/* ---------- Import ---------- */
export function importData(text) {
  let raw;
  try { raw = JSON.parse(String(text || '').replace(/^﻿/, '')); }
  catch (e) { toast('Das ist kein gültiges JSON – bitte prüfen.', 5000); return false; }
  if (raw && raw.kind === 'kueche-backup') { return restoreBackup(raw); }
  if (isArray(raw)) { raw = { recipes: raw }; }
  else if (raw && raw.title && (raw.ingredients || raw.steps)) { raw = { recipes: [raw] }; }
  if (!raw || typeof raw !== 'object') { toast('Unbekanntes Format.'); return false; }
  const recs = (isArray(raw.recipes) ? raw.recipes : []).map(normalizeRecipe).filter(Boolean);

  // Einkauf: shopCustom = direkt auf die Liste, shopStandard = als Standard-Vorlagen merken
  let custN = 0;

  let stdN = 0;
  if (isArray(raw.shopCustom)) {
    const sh = getShop();
    const have = shopCustomByName(sh);
    raw.shopCustom.forEach(c => {
      const o = typeof c === 'string' ? parseQtyName(c) : c;
      if (!o || !o.name || have[norm(o.name)]) { return; }
      const g = groupOf(o.group) ? o.group : classifyExtra(o.name);
      const it = { id: uid(), qty: o.qty ? String(o.qty) : '', name: String(o.name), group: g };
      sh.custom.push(it); have[norm(it.name)] = it; custN++;
    });
    if (custN) { saveShop(sh); }
  }
  if (raw.shopStandard) { stdN = stdAddMany(parseStdSections(raw.shopStandard)); }
  let archN = 0;
  if (isArray(raw.shopArchive)) {
    archN = archAdd(raw.shopArchive.map(l => {
      if (!l) { return null; }
      const d = String(l.datum || l.date || '').slice(0, 10);
      const arts = (isArray(l.artikel) ? l.artikel : isArray(l.items) ? l.items : []).map(x => {
        const o = typeof x === 'string' ? parseQtyName(x) : x;
        if (!o || !o.name) { return null; }
        const r = { name: String(o.name), group: groupOf(o.group) ? o.group : classifyExtra(o.name), extra: true, gekauft: true };
        if (o.qty) { r.qty = String(o.qty); }
        return r;
      }).filter(Boolean);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !arts.length) { return null; }
      return { cid: `imp-${hash(`${d}|${arts.map(x => x.name).join('|')}`)}`, datum: d, quelle: l.quelle || l.source || 'import', titel: l.titel || l.title || '', artikel: arts };
    }));
    if (archN) { scheduleArchSync(); }
  }
  const mine = getMyRecipes();
  recs.forEach(r => { mine[r.id] = cleanRecipe(r); });
  if (recs.length) { store.set(LS.myRecipes, mine); rebuildRecipes(); }
  const weeks = {};
  if (raw.weeks && typeof raw.weeks === 'object') {
    Object.keys(raw.weeks).forEach(k => { if (/^\d{4}-W\d{1,2}$/.test(k)) { weeks[k.replace(/W(\d)$/, 'W0$1')] = normalizeWeek(raw.weeks[k]); } });
  }
  if (raw.weekPlan && !Object.keys(weeks).length) { weeks[planWeekKey()] = normalizeWeek(raw.weekPlan); }
  const missing = {};
  let wkCount = 0;
  Object.keys(weeks).forEach(k => {
    wkCount++;
    DAYS.forEach(d => {
      SLOTS.forEach(s => {
        const id = weeks[k][d.key][s[0]];
        if (id && !state.recipes[id]) { missing[id] = 1; }
        setSlot(k, d.key, s[0], id || null);
      });
    });
  });
  if (!recs.length && !wkCount && !custN && !stdN && !archN) { toast(isArray(raw.shopCustom) || raw.shopStandard || isArray(raw.shopArchive) ? 'Alles schon vorhanden – nichts Neues importiert.' : 'Keine Rezepte, Wochen oder Einkaufsartikel im JSON gefunden.', 5000); return false; }
  renderAll();
  const miss = Object.keys(missing).length;
  const parts = [];
  if (recs.length) { parts.push(`${recs.length} Rezept${recs.length > 1 ? 'e' : ''}`); }
  if (wkCount) { parts.push(`${wkCount} Woche${wkCount > 1 ? 'n' : ''}`); }
  if (custN) { parts.push(`${custN} Artikel auf die Einkaufsliste`); }
  if (stdN) { parts.push(`${stdN} Standard-Artikel`); }
  if (archN) { parts.push(`${archN} Einkaufslisten ins Archiv`); }
  toast(`${parts.join(', ')} importiert ✓${miss ? ` – ${miss} Rezept-ID(s) fehlen noch` : ''}`, 6000);
  return true;
}
export function deleteMyRecipe(id) {
  if (planUi.delArmed !== id) {
    planUi.delArmed = id; clearTimeout(planUi.delTimer);
    planUi.delTimer = setTimeout(() => { planUi.delArmed = null; if (!$('#ioModal').hidden) { renderIO(); } }, 4000);
    renderIO(); return;
  }
  planUi.delArmed = null;
  const mine = getMyRecipes();
  const title = mine[id] && mine[id].title;
  if (mine[id]) { trashPut('recipe', mine[id]); }
  delete mine[id];store.set(LS.myRecipes, mine);rebuildRecipes();renderAll();renderIO();
  toast(`„${title || id}“ gelöscht – 30 Tage im Papierkorb`);
}

/* ---------- Rezeptauswahl (Tippen auf eine Mahlzeit) ---------- */
export const pickUi = { date: null, slot: null, filter: 'slot', query: '' };
export function openPicker(iso, slot) {
  if (!iso || !slot) { return; }
  pickUi.date = iso; pickUi.slot = slot; pickUi.filter = 'slot'; pickUi.query = '';
  const d = parseISO(iso);
  $('#pkSearch').value = '';
  $('#pkHead').textContent = `${slot === 'lunch' ? 'Mittagessen' : 'Abendessen'} wählen`;
  $('#pkSub').textContent = `${fmtDayLong(d)} · KW ${isoWeek(d)}`;
  closeTimerPanel();
  renderPicker();
  $('#pickModal').hidden = false;
  $('#pkList').scrollTop = 0;
}
export function closePicker() { $('#pickModal').hidden = true; try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ } }
export function renderPicker() {
  const d = parseISO(pickUi.date);
  const key = weekKeyOf(d);
  const di = dayIdxOf(d);
  const slot = pickUi.slot;
  const cur = effectiveWeek(key)[di];
  const curId = cur[slot];
  const base = fileSlot(key, DAYS[di].key, slot);
  const want = slot === 'lunch' ? 'mittag' : 'abend';
  const favs = getFavs();
  const q = norm(pickUi.query.trim());
  const words = q ? q.split(/\s+/) : [];
  $('#pkChips').innerHTML = [['slot', slot === 'lunch' ? 'Mittags' : 'Abends'], ['all', 'Alle'], ['fav', 'Favoriten']].map(c => `<button class="chip${pickUi.filter === c[0] ? ' active' : ''}" data-action="pick-filter" data-f="${c[0]}">${bi(c[0] === 'fav' ? 'star' : '', c[1])}</button>`).join('');
  const list = recipeList().filter(r => {
    if (!words.length) {
      if (pickUi.filter === 'slot' && r.category !== want && r.id !== curId) { return false; }
      if (pickUi.filter === 'fav' && favs.indexOf(r.id) < 0) { return false; }
    }
    if (words.length) {
      const hay = norm([r.title, catLabel(r.category)].concat(r.ingredients.map(x => x.name)).join(' '));
      for (let w = 0; w < words.length; w++) { if (hay.indexOf(words[w]) < 0) { return false; } }
    }
    return true;
  }).sort((a, b) => {
    if ((a.id === curId) !== (b.id === curId)) { return a.id === curId ? -1 : 1; }
    const fa = favs.includes(a.id);
    const fb = favs.includes(b.id);
    if (fa !== fb) { return fa ? -1 : 1; }
    return byTitle(a, b);
  });
  let html = '';
  if (curId) { html += `<button class="pk-item pk-none" data-action="pick-set" data-id="">${bi('x', 'Nichts planen')}</button>`; }
  if (cur.changed[slot]) {
    const br = base && state.recipes[base];
    html += `<button class="pk-item pk-revert" data-action="pick-revert">${bi('undo', `Wie in plan.json: ${esc(br ? br.title : 'nichts geplant')}`)}</button>`;
  }
  html += list.map(r => {
    const meta = [catLabel(r.category), r.prepTime ? `${r.prepTime} Min.` : '', servingsText(r), favs.includes(r.id) ? '★ Favorit' : '', state.myIds[r.id] ? 'eigenes' : (!state.currentIds[r.id] ? 'Archiv' : '')].filter(Boolean).join(' · ');
    return `<button class="pk-item${r.id === curId ? ' on' : ''}" data-action="pick-set" data-id="${esc(r.id)}"><span class="bi start"><span class="rc-dish ${catClass(r.category)}">${ico(dishIcon(r.title))}</span><span class="pk-text"><b>${esc(r.title)}</b><small>${esc(meta)}</small></span>${r.id === curId ? ico('check') : ''}</span></button>`;
  }).join('');
  if (!list.length) { html += `<p class="ev-empty">Keine passenden Rezepte${pickUi.filter !== 'all' && !words.length ? ' – tippe auf „Alle“.' : '.'}</p>`; }
  $('#pkList').innerHTML = html;
}
export function pickSet(id) {
  const iso = pickUi.date;
  const slot = pickUi.slot;
  const d = parseISO(iso);
  const r = id && state.recipes[id];
  setSlotByDate(iso, slot, id || null);
  closePicker();renderAll();
  toast(`${DAYS[dayIdxOf(d)].short} ${fmtShort(d)} ${slot === 'lunch' ? 'Mittag' : 'Abend'}: ${r ? r.title : 'nichts geplant'}`);
}
export function pickRevert() {
  const d = parseISO(pickUi.date);
  const key = weekKeyOf(d);
  const dk = DAYS[dayIdxOf(d)].key;
  setSlot(key, dk, pickUi.slot, fileSlot(key, dk, pickUi.slot));
  closePicker();renderAll();toast('Wieder wie in plan.json');
}

/* ---------- Aus dem Rezeptbuch einplanen ---------- */
export const schedUi = { id: null, slot: 'dinner', offset: 0 };
export function openSched(id) {
  const r = state.recipes[id];
  if (!r) { return; }
  schedUi.id = id; schedUi.slot = r.category === 'mittag' ? 'lunch' : 'dinner'; schedUi.offset = 0;
  $('#scRecipe').innerHTML = `<span class="rc-dish ${catClass(r.category)}">${ico(dishIcon(r.title))}</span><span>${esc(r.title)}</span>`;
  closeTimerPanel();
  renderSched();
  $('#schedModal').hidden = false;
}
export function closeSched() { $('#schedModal').hidden = true; }
export function renderSched() {
  const today = todayISO();
  let html = '';
  $('#scSlot').innerHTML = SLOTS.map(s => `<button class="${schedUi.slot === s[0] ? 'active' : ''}" data-action="sched-slot" data-slot="${s[0]}">${s[1]}</button>`).join('');
  for (let w = 0; w < 2; w++) {
    const key = shiftWeekKey(currentWeekKey(), schedUi.offset + w);
    const week = effectiveWeek(key);
    const rel = weekRelText(key);
    html += `<div class="sc-week"><div class="sc-wk-head">KW ${weekNum(key)} · ${weekRangeText(mondayOfKey(key))}${rel ? ` · ${rel}` : ''}</div><div class="sc-days">`;
    week.forEach((day, i) => {
      const iso = isoDate(day.date);
      const cur = day[schedUi.slot];
      const r = cur && state.recipes[cur];
      const past = iso < today;
      html += `<button class="sc-day${past ? ' past' : ''}${iso === today ? ' today' : ''}${cur === schedUi.id ? ' on' : ''}" data-action="sched-set" data-date="${iso}"${past ? ' disabled' : ''}><b>${DAYS[i].short} ${fmtShort(day.date)}</b><span>${cur === schedUi.id ? '✓ eingeplant' : (r ? esc(r.title) : 'frei')}</span></button>`;
    });
    html += '</div></div>';
  }
  $('#scDays').innerHTML = html;
  $('#scPrev').disabled = schedUi.offset <= 0;
}
export function schedSet(iso) {
  const r = state.recipes[schedUi.id];
  const d = parseISO(iso);
  const slot = schedUi.slot;
  setSlotByDate(iso, slot, schedUi.id);
  closeSched();renderAll();
  toast(`„${r ? r.title : ''}“ eingeplant: ${DAYS[dayIdxOf(d)].short} ${fmtShort(d)} ${slot === 'lunch' ? 'Mittag' : 'Abend'}`);
}

export function downloadExport() {
  if (nativeBridge) { downloadText('plan.json', exportText()); return; }
  const text = exportText();
  const a = document.createElement('a');
  if (!('download' in a) || !window.Blob || !window.URL || !URL.createObjectURL) {
    showCopyModal('plan.json', text, 'Herunterladen geht in diesem Browser nicht. Tippe auf „Alles markieren“ und kopiere den Text.');
    return;
  }
  const blob = new Blob([text], { type: 'application/json' });
  a.href = URL.createObjectURL(blob);a.download = 'plan.json';
  document.body.appendChild(a);a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); if (a.parentNode) { a.parentNode.removeChild(a); } }, 1500);
}

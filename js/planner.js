/* Küchen-App · planner.js – Wochen planen, Rezept-Editor, Import/Export, Verlauf, Papierkorb, Sicherung */
import { $, DAYS, LS, SLOTS, dishIcon, esc, fmtDayLong, fmtShort, hasOwn, hash, ico, isArray, isoDate, isoWeek, norm, pad, parseISO, slug, store, toast, todayISO, uid } from './util.js';
import { archivedCount, catClass, catLabel, currentWeekKey, dayIdxOf, effectiveWeek, fileSlot, getFavs, getMyRecipes, getPlans, importWeeks, mondayOfKey, normIngredient, normalizeRecipe, rebuildRecipes, recipeCount, recipeList, revertWeek, setSlots, setSlotByDate, shiftWeekKey, state, weekCount, weekKeyOf, weekNum, weekRelText } from './state.js';
import { bi, planStatusText, renderWeekPage } from './views.js';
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
export const planUi = { armed: null, undo: null, delArmed: null, delTimer: null };
function planWeekKey() { return shiftWeekKey(currentWeekKey(), state.weekOffset); }

// Ein Schritt zurück, nur solange die betroffene Woche noch unverändert ist.
// Insbesondere keine inzwischen eingetroffenen Änderungen anderer Geräte überschreiben.
function signature(key) {
  // Der Geräteabgleich sortiert Schlüssel neu, die Werte bleiben dabei identisch.
  const data = getPlans()[key] || {};
  return JSON.stringify([DAYS.map(d => Object.entries(data[d.key] || {}).sort()), state.plan?.weeks?.[key]]);
}
export function canUndoPlan(key) {
  const u = planUi.undo;
  return !!u && u.key === key && u.after === signature(key);
}
function changePlan(key, change) {
  planUi.armed = null;
  const before = getPlans()[key];
  change();
  if (JSON.stringify(before) !== JSON.stringify(getPlans()[key])) {
    planUi.undo = { key, before, after: signature(key) };
  }
  renderAll();
}
export function undoPlan(key) {
  if (!canUndoPlan(key)) { renderAll(); toast('Der Plan wurde inzwischen geändert.'); return; }
  const plans = getPlans();
  if (planUi.undo.before) { plans[key] = planUi.undo.before; } else { delete plans[key]; }
  planUi.undo = null; planUi.armed = null;
  store.set(LS.plans, plans);
  renderAll(); toast(`Änderung in KW ${weekNum(key)} zurückgenommen`);
}

// Bestätigung gilt nur für die sichtbare Woche und den gezeigten Datenstand.
export function planAction(key, action, confirm = false) {
  if (key !== planWeekKey()) { return; }
  const prev = shiftWeekKey(key, -1);
  const stamp = signature(key) + (action === 'copy' ? signature(prev) : '');
  const armed = planUi.armed;
  planUi.armed = null;
  if (action === 'copy' && !weekCount(prev).planned) {
    renderEdit(); toast('Die Vorwoche ist leer.'); return;
  }
  if (confirm) {
    if (!armed || armed.key !== key || armed.action !== action || armed.stamp !== stamp || state.view !== 'edit') {
      renderAll(); toast('Der Plan wurde inzwischen geändert.'); return;
    }
  } else if (action !== 'copy' || weekCount(key).planned) {
    if (state.view === 'edit') { planUi.armed = { key, action, stamp }; }
    renderAll(); return;
  }
  if (action === 'revert') {
    changePlan(key, () => revertWeek(key));
    toast(`Originalplan für KW ${weekNum(key)} wiederhergestellt`);
    return;
  }
  const source = action === 'copy' ? effectiveWeek(prev) : null;
  changePlan(key, () => {
    setSlots(key, DAYS.flatMap((d, i) => SLOTS.map(([slot]) => [d.key, slot, source ? source[i][slot] : null])));
  });
  toast(source ? 'Vorwoche übernommen' : `KW ${weekNum(key)} geleert`);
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
  list = list.filter(r => !r.leftoverFrom && !r.ingredients.some(g => RX_LEFTOVER.test(norm(`${g.name} ${g.note || ''}`))));
  const choices = [];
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
      used[r.id] = 1; choices.push([d.key, s[0], r.id]); n++;
    });
  });
  if (choices.length) { changePlan(key, () => setSlots(key, choices)); }
  toast(n ? `${n} freie Mahlzeiten gefüllt` : 'Keine passenden Vorschläge für freie Mahlzeiten.');
}

export function renderEdit() { renderWeekPage(true); }

export function renderIO() {
  const prevImp = $('#impText');
  const impVal = prevImp ? prevImp.value : '';
  const key = planWeekKey();
  const mine = getMyRecipes();
  const mineIds = Object.keys(mine).sort((a, b) => (mine[a].title || '') < (mine[b].title || '') ? -1 : 1);
  const arch = archivedCount();
  $('#ioBody').innerHTML =
    `<div class="io-cols"><div class="card import-card"><h2>Importieren</h2><p class="muted">Eigene Änderungen bleiben erhalten, auch bewusst geleerte Mahlzeiten. Fehlende Felder werden beim Import ausgelassen.</p><p class="muted">JSON einfügen oder eine Datei wählen. Ein <code>weekPlan</code> ohne Woche gilt für KW ${weekNum(key)}. <code>shopCustom</code> ergänzt die Einkaufsliste, <code>shopStandard</code> den Standard-Einkauf.</p><textarea id="impText" spellcheck="false" placeholder='{ "recipes": [ … ], "weeks": { "2026-W51": { "monday": { "lunch": "…", "dinner": "…" } } } }'></textarea><div class="btn-row"><button class="btn primary" data-action="import-run">${bi('download', 'Importieren')}</button><label class="btn soft file-btn">${bi('copy', 'Datei wählen')}<input type="file" id="impFile" accept=".json,application/json,text/plain"></label></div>${mineIds.length ? `<div class="my-recipes"><h3>Eigene / importierte Rezepte (${mineIds.length})</h3><ul>${mineIds.map(id => {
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
  if (state.recipes[id]?.leftoverFrom) { r.leftoverFrom = state.recipes[id].leftoverFrom; }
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
  const weeks = {};
  for (const [k, week] of Object.entries(raw.weeks || {})) {
    const key = k.replace(/W(\d)$/, 'W0$1');
    if (!/^\d{4}-W\d{2}$/.test(key) || weekKeyOf(mondayOfKey(key)) !== key || hasOwn(weeks, key)) {
      toast('Ungültige oder doppelte Kalenderwoche. Bitte die Wochenangaben prüfen.', 5000);
      return false;
    }
    weeks[key] = week;
  }
  if (raw.weekPlan && !Object.keys(weeks).length) { weeks[planWeekKey()] = raw.weekPlan; }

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
  let importedRecipes = 0;
  recs.forEach(r => {
    if (mine[r.id]?.edited) { return; }
    mine[r.id] = cleanRecipe(r);
    importedRecipes++;
  });
  if (importedRecipes) { store.set(LS.myRecipes, mine); rebuildRecipes(); }
  const { count: wkCount, kept, skipped } = importWeeks(weeks);
  const protectedCount = kept + recs.length - importedRecipes;
  if (!importedRecipes && !wkCount && !custN && !stdN && !archN) {
    if (skipped) { toast('Keine passenden Rezept-IDs gefunden. Der Plan bleibt unverändert.', 6000); }
    else if (protectedCount) { toast('Eigene Rezepte beibehalten. Keine Änderungen nötig.'); }
    else { toast(isArray(raw.shopCustom) || raw.shopStandard || isArray(raw.shopArchive) ? 'Alles schon vorhanden – nichts Neues importiert.' : 'Keine Rezepte, Wochen oder Einkaufsartikel im JSON gefunden.', 5000); }
    return false;
  }
  renderAll();
  const parts = [];
  if (importedRecipes) { parts.push(`${importedRecipes} Rezept${importedRecipes > 1 ? 'e' : ''}`); }
  if (wkCount) { parts.push(`${wkCount} Woche${wkCount > 1 ? 'n' : ''}`); }
  if (custN) { parts.push(`${custN} Artikel auf die Einkaufsliste`); }
  if (stdN) { parts.push(`${stdN} Standard-Artikel`); }
  if (archN) { parts.push(`${archN} Einkaufslisten ins Archiv`); }
  const keptText = protectedCount ? ` · ${protectedCount} eigene Änderung${protectedCount > 1 ? 'en' : ''} behalten` : '';
  const skippedText = skipped ? ` · ${skipped} unbekannte Rezept-ID${skipped > 1 ? 's' : ''} übersprungen` : '';
  toast(`${parts.join(', ')} importiert ✓${keptText}${skippedText}`, 6000);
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
  if (planUi.armed) { planUi.armed = null; renderEdit(); }
  pickUi.stamp = signature(weekKeyOf(parseISO(iso)));
  pickUi.date = iso; pickUi.slot = slot; pickUi.filter = 'slot'; pickUi.query = '';
  const d = parseISO(iso);
  $('#pkSearch').closest('label').hidden = false;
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
  if (curId) {
    html += `<div class="pick-actions"><button class="btn soft small" data-action="pick-move">${bi('swap', 'Tauschen oder verschieben')}</button><button class="btn small" data-action="pick-set" data-id="">${bi('x', 'Entfernen')}</button></div>`;
  }
  if (cur.changed[slot]) {
    const br = base && state.recipes[base];
    html += `<button class="pk-item pk-revert" data-action="pick-revert">${bi('undo', `Original wiederherstellen · ${esc(br ? br.title : 'nichts geplant')}`)}</button>`;
  }
  html += list.map(r => {
    const meta = [catLabel(r.category), r.prepTime ? `${r.prepTime} Min.` : '', servingsText(r), favs.includes(r.id) ? '★ Favorit' : '', state.myIds[r.id] ? 'eigenes' : (!state.currentIds[r.id] ? 'Archiv' : '')].filter(Boolean).join(' · ');
    return `<button class="pk-item${r.id === curId ? ' on' : ''}" data-action="pick-set" data-id="${esc(r.id)}"><span class="bi start"><span class="rc-dish ${catClass(r.category)}">${ico(dishIcon(r.title))}</span><span class="pk-text"><b>${esc(r.title)}</b><small>${esc(meta)}</small></span>${r.id === curId ? ico('check') : ''}</span></button>`;
  }).join('');
  if (!list.length) { html += `<p class="ev-empty">Keine passenden Rezepte${pickUi.filter !== 'all' && !words.length ? ' – tippe auf „Alle“.' : '.'}</p>`; }
  $('#pkList').innerHTML = html;
}
// Auf dem Touchscreen bleibt Wischen der Navigation vorbehalten.
// Bei belegtem Ziel wird getauscht, bei freiem Ziel verschoben.
export function pickMove() {
  const d = parseISO(pickUi.date);
  const key = weekKeyOf(d);
  const week = effectiveWeek(key);
  const from = dayIdxOf(d);
  const source = week[from][pickUi.slot];
  if (!source) { closePicker(); return; }
  if (pickerStale(key)) { return; }
  $('#pkHead').textContent = 'Tauschen oder verschieben';
  $('#pkSub').textContent = `${state.recipes[source]?.title || 'Gericht'} · Freies Feld verschiebt, belegtes Feld tauscht.`;
  $('#pkSearch').closest('label').hidden = true;
  $('#pkChips').innerHTML = `<button class="chip" data-action="pick" data-date="${pickUi.date}" data-slot="${pickUi.slot}">${bi('chevL', 'Rezeptauswahl')}</button>`;
  $('#pkList').innerHTML = week.map((day, i) => `<div class="move-row"><b>${DAYS[i].short}</b>${SLOTS.map(([slot, label]) => {
    const id = day[slot];
    const current = i === from && slot === pickUi.slot;
    return `<button data-action="pick-target" data-day="${i}" data-slot="${slot}"${current ? ' disabled' : ''}><small>${label}</small>${current ? 'Ausgewählt' : id ? esc(state.recipes[id]?.title || 'Rezept fehlt') : 'Hierhin verschieben'}</button>`;
  }).join('')}</div>`).join('');
  $('#pkList').scrollTop = 0;
  $('#pkChips button').focus({ preventScroll: true });
}
function pickerStale(key) {
  if (pickUi.stamp === signature(key)) { return false; }
  closePicker(); renderAll(); toast('Der Plan wurde inzwischen geändert. Bitte erneut auswählen.');
  return true;
}
export function pickTarget(i, slot) {
  const d = parseISO(pickUi.date);
  const key = weekKeyOf(d);
  if (pickerStale(key)) { return; }
  const week = effectiveWeek(key);
  const from = dayIdxOf(d);
  const to = week[i][slot];
  const source = week[from][pickUi.slot];
  closePicker();
  changePlan(key, () => setSlots(key, [
    [DAYS[from].key, pickUi.slot, to],
    [DAYS[i].key, slot, source]
  ]));
  toast(to ? 'Gerichte getauscht' : 'Gericht verschoben');
}
export function pickSet(id) {
  const iso = pickUi.date;
  const slot = pickUi.slot;
  const d = parseISO(iso);
  if (pickerStale(weekKeyOf(d))) { return; }
  closePicker();
  changePlan(weekKeyOf(d), () => setSlotByDate(iso, slot, id || null));
  toast(`${DAYS[dayIdxOf(d)].short} ${fmtShort(d)} · ${slot === 'lunch' ? 'Mittag' : 'Abend'} ${id ? 'geplant' : 'entfernt'}`);
}
export function pickRevert() {
  const d = parseISO(pickUi.date);
  pickSet(fileSlot(weekKeyOf(d), DAYS[dayIdxOf(d)].key, pickUi.slot));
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
  closeSched();
  changePlan(weekKeyOf(d), () => setSlotByDate(iso, slot, schedUi.id));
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

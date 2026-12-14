/* Küchen-App · app.js – Einstieg: Status, Uhr, Rendern, Ereignisse, Start */
// Reihenfolge: Grundlagen zuerst (util hängt von keinem anderen Modul ab)
import { initDialogs } from './dialogs.js';
import { $, $$, LS, SYNC_WATCH, fmtTop, ico, pad, setClass, store, toast, todayISO, todayIndex } from './util.js';
import { applyPlan, loadPlan, rebuildRecipes, shiftWeekKey, state, toggleFav } from './state.js';
import { chooseVariant, fitDashboard, planStatusText, renderBook, renderToday, renderWeek } from './views.js';
import { closeCook, hideCook, openCook, resetCook, setFactor, toggleCooked, toggleIng, toggleStep } from './cook.js';
import { archAddToList, archRepeat, closeModal, closeShopEdit, copyText, modalSelect, openShopEdit, renderShop, restoreShopEdit, saveShopEdit, shopAdd, shopCheck, shopCopy, shopDay, shopForWeek, shopHide, shopQuick, shopReset, shopRestore, shopUi, shopViewWeek, stdDel, stdRemember, stdRestore, stdToggle } from './shopping.js';
import { closeHist, closeIO, closePicker, closeRecEditor, closeSched, deleteMyRecipe, deleteRecEditor, downloadBackup, downloadExport, exportText, histUi, importData, loadHist, openHist, openIO, openPicker, openRecEditor, openSched, pickMove, pickRevert, pickSet, pickTarget, pickUi, planAction, planSuggest, planUi, undoPlan, renderEdit, renderHist, renderIO, renderPicker, renderSched, restoreSnapshot, saveRecEditor, schedSet, schedUi, trashRestore, updateExportPreview } from './planner.js';
import { acquireWake, addTimer, alarms, beep, pickTone, bootOk, closeTimerPanel, dismissAlarm, ensureAudio, fsRequest, nativeBridge, nativePost, openTimerPanel, postTimersNative, registerSW, renderTimerList, tickTimers, timerAction, toggleFullscreen, toggleWake, updateFsUI, updateWakeUI, wakeLock, wakeWanted } from './timers.js';
import { calMode, calSelect, calShift, calToday, closeEventEditor, deleteEventFromEditor, evEdit, openEventEditor, renderCal, renderSwatches, saveEventFromEditor, toggleEventDone } from './calendar.js';
import { closeWeather, loadWeather, openWeather } from './weather.js';
import { applyFamInput, pasteFamInput, closeSyncSettings, createFamKey, disarmSyncOff, getSyncCfg, handleSetupHash, openSyncSettings, removeSync, renderFamSettings, saveHousehold, savePeople, saveQuotes, snoozeSyncBanner, saveSyncSettings, setFamSet, setSyncStatus, shareSetup, showSetupQr, syncNow, wxPick, wxSearch } from './sync.js';
import { ambientMinute, ambientOn, checkIdle, exitAmbient, markActivity, renderAmbient, setAmbientAuto, startAmbientNow, updateAmbientPhoto, updateSeason } from './ambient.js';

/* =========================================================
   Status, Uhr & Render
   ========================================================= */
export function updateStatusUI() {
  setClass($('#reloadBtn'), 'spinning', state.loading);
  $('#statusDot').className = `status-dot${state.source === 'network' ? ' ok' : state.source === 'cache' ? ' off' : ''}`;
  const st = planStatusText();
  $('#reloadBtn').title = `Plan neu laden${st ? ` – ${st}` : ''}`;
}
export function renderAll() { renderToday(); renderWeek(); renderBook(); renderShop(); renderCal(); renderEdit(); updateStatusUI(); if (ambientOn) { renderAmbient(); } }
// Abhaken: nur das gerade getippte Kästchen kurz „ploppen“ lassen (die Liste wird neu gezeichnet)
function popDone(sel) {
  const el = document.querySelector(sel);
  if (el && el.classList.contains('done')) { el.classList.add('just'); setTimeout(() => el.classList.remove('just'), 400); }
}
let cancelTouch = () => {};
function setView(v) {
  cancelTouch();
  if (state.cookId) { closeCook(); }
  closeTimerPanel();
  planUi.armed = null;
  state.view = v;
  ['today', 'week', 'book', 'shop', 'cal', 'edit'].forEach(n => { setClass(document.body, `v-${n}`, n === v); });
  $$('.view').forEach(s => { s.hidden = s.getAttribute('data-view') !== v; });
  // „Planen“ ist eine Unterseite vom Wochenplan: dort bleibt der Wochenplan-Tab markiert
  $$('.tab').forEach(t => { const tv = t.getAttribute('data-view'); const on = tv === v || (v === 'edit' && tv === 'week'); setClass(t, 'active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
  if (v === 'shop') { renderShop(); }
  if (v === 'cal') { renderCal(); }
  if (v === 'week') { renderWeek(); }
  if (v === 'edit') { renderEdit(); }
  window.scrollTo(0, 0);
  fitDashboard();
}
/* Dunkles Design: abends automatisch, per Einstellung aus oder immer */
function darkMode() { const m = store.get(LS.dark, 'auto'); return ['off', 'auto', 'on'].includes(m) ? m : 'auto'; }
function applyTheme(now = new Date()) {
  const m = darkMode(), h = now.getHours();
  const dark = m === 'on' || (m === 'auto' && (h >= 21 || h < 6));
  if (document.documentElement.classList.contains('theme-dark') !== dark) {
    document.documentElement.classList.toggle('theme-dark', dark);
    if (!ambientOn) { const meta = document.querySelector('meta[name="theme-color"]'); if (meta) { meta.setAttribute('content', dark ? '#1B1714' : '#FAF8F5'); } }
  }
  for (const b of $$('#darkSeg button')) { setClass(b, 'active', b.getAttribute('data-m') === m); }
}
function tickClock() {
  const now = new Date();
  applyTheme(now);
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $('#clockTime').textContent = hm;
  $('#clockDate').textContent = fmtTop(now);
  const t = todayISO();
  if (t !== state.today) { planUi.armed = null; state.today = t; state.dayIndex = todayIndex(); state.weekOffset = 0; state.quoteOffset = 0; updateSeason(); renderAll(); }
  if (ambientOn) {
    if (now.getMinutes() !== ambientMinute) { renderAmbient(); }
    else { const at = $('#ambTime'); if (at) { at.textContent = hm; } }
  } else {
    checkIdle();
  }
}

/* =========================================================
   Events
   ========================================================= */
function navigateWeek(step) {
  planUi.armed = null;
  if (step) { state.weekOffset += step; }
  else { state.weekOffset = 0; state.dayIndex = todayIndex(); }
  renderToday(); renderWeek(); renderEdit();
}
const actions = {
  'view': function (el) { setView(el.getAttribute('data-view')); },
  'day-prev': function () { if (state.dayIndex > 0) { state.dayIndex--; } else { state.weekOffset--; state.dayIndex = 6; } renderToday(); renderWeek(); },
  'day-next': function () { if (state.dayIndex < 6) { state.dayIndex++; } else { state.weekOffset++; state.dayIndex = 0; } renderToday(); renderWeek(); },
  'day-today': function () { state.dayIndex = todayIndex(); state.weekOffset = 0; renderToday(); renderWeek(); },
  'week-prev': () => navigateWeek(-1),
  'week-next': () => navigateWeek(1),
  'week-now': () => navigateWeek(0),
  'plan-week': () => setView('edit'),
  'plan-w-prev': () => navigateWeek(-1),
  'plan-w-next': () => navigateWeek(1),
  'plan-w-now': () => navigateWeek(0),
  'plan-copy': el => planAction(el.dataset.week, 'copy'),
  'plan-copy-direct': el => planAction(el.dataset.week, 'copy'),
  'plan-suggest': el => planSuggest(el.dataset.week),
  'plan-clear': el => planAction(el.dataset.week, 'clear'),
  'plan-revert': el => planAction(el.dataset.week, 'revert'),
  'plan-confirm': el => planAction(el.dataset.week, el.dataset.operation, true),
  'plan-cancel': () => { planUi.armed = null; renderEdit(); },
  'plan-undo': el => undoPlan(el.dataset.week),
  'shop-for-week': el => { if (shopForWeek(el.dataset.week)) { setView('shop'); } },
  'pick-move': () => pickMove(),
  'pick-target': el => pickTarget(+el.dataset.day, el.dataset.slot),
  'pick': function (el) { openPicker(el.getAttribute('data-date'), el.getAttribute('data-slot')); },
  'pick-close': function () { closePicker(); },
  'pick-set': function (el) { pickSet(el.getAttribute('data-id')); },
  'pick-revert': function () { pickRevert(); },
  'pick-filter': function (el) { pickUi.filter = el.getAttribute('data-f'); renderPicker(); },
  'sched': function (el) { openSched(el.getAttribute('data-id')); },
  'sched-close': function () { closeSched(); },
  'sched-slot': function (el) { schedUi.slot = el.getAttribute('data-slot'); renderSched(); },
  'sched-set': function (el) { schedSet(el.getAttribute('data-date')); },
  'sched-prev': function () { if (schedUi.offset > 0) { schedUi.offset--; renderSched(); } },
  'sched-next': function () { schedUi.offset++; renderSched(); },
  'import-run': function () { if (importData($('#impText').value)) { $('#impText').value = ''; renderIO(); } },
  'myrec-del': function (el) { deleteMyRecipe(el.getAttribute('data-id')); },
  'shop-week-prev': function () { shopUi.week = shiftWeekKey(shopViewWeek(), -1); renderShop(); },
  'shop-week-next': function () { shopUi.week = shiftWeekKey(shopViewWeek(), 1); renderShop(); },
  'shop-week-now': function () { shopUi.week = null; renderShop(); },
  'select-day': function (el) { state.dayIndex = +el.getAttribute('data-day'); renderToday(); setView('today'); },
  'cook': function (el) { openCook(el.getAttribute('data-id')); },
  'cook-close': function () { closeCook(); },
  'cook-reset': function () { resetCook(); },
  'cook-done': function () { toggleCooked(); },
  'fav': function (el) { toggleFav(el.getAttribute('data-id')); },
  'filter': function (el) { state.filter = el.getAttribute('data-filter'); renderBook(); },
  'search-clear': function () { $('#search').value = ''; state.query = ''; renderBook(); },
  'ing': function (el) { haptic(8); const i = el.getAttribute('data-i'); toggleIng(+i); popDone(`.ing[data-i="${i}"]`); },
  'step': function (el) { haptic(8); toggleStep(+el.getAttribute('data-i')); },
  'factor': function (el) { setFactor(+el.getAttribute('data-f')); },
  'step-timer': function (el) { addTimer(+el.getAttribute('data-min'), el.getAttribute('data-label')); },
  'timer-open': function () { openTimerPanel(); },
  'timer-close': function () { closeTimerPanel(); },
  'timer-quick': function (el) { addTimer(+el.getAttribute('data-min'), $('#customLabel').value.trim()); },
  'timer-custom': function () {
    const v = parseFloat(String($('#customMin').value).replace(',', '.'));
    addTimer(v, $('#customLabel').value.trim());
    $('#customLabel').value = '';
  },
  'custom-inc': function () { const i = $('#customMin'); i.value = Math.min(600, (parseInt(i.value, 10) || 0) + 1); },
  'custom-dec': function () { const i = $('#customMin'); i.value = Math.max(1, (parseInt(i.value, 10) || 2) - 1); },
  't-add': function (el) { timerAction(el.getAttribute('data-tid'), 'add'); },
  't-toggle': function (el) { timerAction(el.getAttribute('data-tid'), 'toggle'); },
  't-cancel': function (el) { timerAction(el.getAttribute('data-tid'), 'cancel'); },
  'sound-test': function () { ensureAudio(); setTimeout(beep, 50); },
  'tone-pick': function (el) { pickTone(el.getAttribute('data-tone')); },
  'alarm-dismiss': function () { dismissAlarm(false); },
  'alarm-snooze': function () { dismissAlarm(true); },
  'wake': function () { toggleWake(); },
  'wake-set': function (el) { if ((el.getAttribute('data-on') === '1') !== wakeWanted) { toggleWake(); } },
  'reload': function () { loadPlan({ manual: true }); },
  'fullscreen': function () { toggleFullscreen(); },
  'export-copy': function () { copyText(exportText(), 'JSON in die Zwischenablage kopiert ✓', 'plan.json kopieren'); },
  'export-download': function () { downloadExport(); },
  'shop-check': function (el) { haptic(10); const k = el.getAttribute('data-key'); shopCheck(k); popDone(`.shop-item[data-key="${CSS.escape(k)}"]`); },
  'shop-hide': function (el) { shopHide(el.getAttribute('data-key')); },
  'shop-restore': function (el) { shopRestore(el.getAttribute('data-key')); },
  'shop-edit': function (el) { openShopEdit(el.getAttribute('data-key')); },
  'shop-edit-close': function () { closeShopEdit(); },
  'shop-edit-save': function () { saveShopEdit(); },
  'shop-edit-restore': function () { restoreShopEdit(); },
  'shop-day': function (el) { shopDay(el.getAttribute('data-date')); },
  'shop-quick': function (el) { shopQuick(el.getAttribute('data-q')); },
  'shop-hidden-toggle': function () { shopUi.hiddenOpen = !shopUi.hiddenOpen; renderShop(); },
  'shop-add': function () { shopAdd(); },
  'shop-reset': function () { shopReset(); },
  'shop-copy': function () { shopCopy(); },
  'shop-pane': function (el) { shopUi.pane = el.getAttribute('data-p') === 'extra' ? 'extra' : 'meals'; renderShop(); window.scrollTo(0, 0); },
  'std-toggle': function (el) { haptic(10); stdToggle(el.getAttribute('data-id')); },
  'std-edit': function () { shopUi.stdEdit = !shopUi.stdEdit; renderShop(); },
  'std-del': function (el) { stdDel(el.getAttribute('data-id')); },
  'std-restore': function () { stdRestore(); },
  'std-remember': function (el) { stdRemember(el.getAttribute('data-key')); },
  'io-open': function () { openIO(); },
  'rec-new': function () { openRecEditor(null); },
  'book-view': function (el) { store.set(LS.bookView, el.getAttribute('data-v')); renderBook(); },
  'rec-edit': function (el) { openRecEditor(el.getAttribute('data-id')); },
  'rec-close': function () { closeRecEditor(); },
  'rec-save': function () { saveRecEditor(); },
  'rec-del': function () { deleteRecEditor(); },
  'hist-open': function (el) { openHist(el.getAttribute('data-m')); },
  'hist-close': function () { closeHist(); },
  'hist-mode': function (el) { histUi.mode = el.getAttribute('data-m'); if (histUi.mode === 'hist' && !histUi.list) { loadHist(); } else { renderHist(); } },
  'hist-restore': function (el) { restoreSnapshot(+el.getAttribute('data-id')); },
  'trash-restore': function (el) { trashRestore(el.getAttribute('data-k')); },
  'backup-download': function () { downloadBackup(); },
  'arch-add': function (el) { archAddToList(el.getAttribute('data-k')); },
  'arch-repeat': function () { archRepeat(); },
  'io-close': function () { closeIO(); },
  'modal-close': function () { closeModal(); },
  'modal-select': function () { modalSelect(); },
  'quote-prev': function () { state.quoteOffset--; renderToday(); },
  'quote-next': function () { state.quoteOffset++; renderToday(); },
  'cal-prev': function () { calShift(-1); },
  'cal-next': function () { calShift(1); },
  'cal-today': function () { calToday(); },
  'cal-mode': function (el) { calMode(el.getAttribute('data-mode')); },
  'cal-select': function (el) { calSelect(el.getAttribute('data-date')); },
  'ev-new': function (el) { openEventEditor(null, el.getAttribute('data-date')); },
  'ev-edit': function (el) { openEventEditor(el.getAttribute('data-id')); },
  'ev-toggle': function (el) { const on = toggleEventDone(el.getAttribute('data-id')); toast(on ? 'Termin abgehakt ✓' : 'Termin wieder offen'); },
  'ev-close': function () { closeEventEditor(); },
  'ev-save': function () { saveEventFromEditor(); },
  'ev-color': function (el) { evEdit.color = el.getAttribute('data-color') || ''; renderSwatches(); },
  'ev-clear-time': function () { $('#evTime').value = ''; $('#evEnd').value = ''; toast('Termin ist jetzt ganztägig'); },
  'ev-delete': function () { deleteEventFromEditor(); },
  'ev-done-toggle': function () {
    if (!evEdit.id) { return; }
    const id = evEdit.id;
    closeEventEditor();
    const on = toggleEventDone(id);
    toast(on ? 'Als erledigt markiert ✓' : 'Wieder als offen markiert');
  },
  'ambient-exit': function () { exitAmbient(); },
  'ambient-start': function () { startAmbientNow(); },
  'amb-auto': function (el) { setAmbientAuto(+el.getAttribute('data-min')); },
  'settings': function () { openSyncSettings(); },
  'sync-open': function () {
    openSyncSettings();
    // Noch nicht verbunden: direkt zum Verbinden-Feld springen
    if (!getSyncCfg()) { setTimeout(() => { const b = $('#famBox'); if (b && b.scrollIntoView) { b.scrollIntoView({ block: 'center' }); } }, 80); }
  },
  'wx-open': function () { openWeather(); },
  'wx-close': function () { closeWeather(); },
  'sync-hint-later': function () { snoozeSyncBanner(); },
  'sync-close': function () { closeSyncSettings(); },
  'fam-create': function () { createFamKey(); },
  'wx-search': function () { wxSearch(); },
  'wx-pick': function (el) { wxPick(+el.getAttribute('data-i')); },
  'wx-reset': function () { setFamSet('weather', null); renderFamSettings(); loadWeather(); toast('Wetter-Ort aus plan.json'); },
  'q-save': function () { saveQuotes(); },
  'hh-save': function () { saveHousehold(); },
  'dark-set': function (el) { store.set(LS.dark, el.getAttribute('data-m')); applyTheme(); },
  'people-save': function () { savePeople(); },
  'fam-share': function () { shareSetup(); },
  'fam-qr': function () { showSetupQr(); },
  'fam-apply': function () { applyFamInput(); },
  'fam-paste': function () { pasteFamInput(); },
  'sync-save': function () { saveSyncSettings(); },
  'sync-now': function () { if (!getSyncCfg()) { toast('Bitte zuerst URL und API Key speichern.'); return; } syncNow(); },
  'sync-off': function () { removeSync(); }
};

/* ---------- Spürbares Feedback: Vibration (Android) bzw. Taptic-Klick (iPhone ab iOS 18) ---------- */
let hapticLabel = null;

const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && 'ontouchend' in document);
function haptic(ms) {
  try {
    if (nativeBridge) { nativePost({ type: 'haptic', style: (ms || 12) >= 15 ? 'medium' : 'light' }); return; }
    if (navigator.vibrate) { navigator.vibrate(ms || 12); return; }
    if (!isIOS) { return; }
    if (!hapticLabel) {
      // iOS kennt keine Vibration für Webseiten; ein unsichtbarer System-Schalter löst den Taptic-Klick aus
      hapticLabel = document.createElement('label');
      hapticLabel.setAttribute('aria-hidden', 'true');
      hapticLabel.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0';
      hapticLabel.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      document.body.appendChild(hapticLabel);
    }
    hapticLabel.click();
  } catch (e) { /* kein Feedback möglich – egal */ }
}
function onUserGesture() {
  markActivity();
  ensureAudio();
  if (wakeWanted && !wakeLock) { acquireWake(); }
}

function bindEvents() {
  const longPress = { timer: null, until: 0, el: null, touchAt: 0, x: 0, y: 0 };
  function longTarget(e) { let t = e.target; if (t && t.nodeType !== 1) { t = t.parentNode; } if (t && t.closest && t.closest('.mh-edit,.fav,.rc-plan,.recipe-variant')) { return null; } return t && t.closest ? t.closest('[data-long]') : null; }
  function endHold() { clearTimeout(longPress.timer); if (longPress.el) { setClass(longPress.el, 'holding', false); longPress.el = null; } }
  function fireLong(el) {
    cancelTouch();
    if (!el.isConnected || blocked()) { return; }
    longPress.until = Date.now() + 450;
    setClass(el, 'holding', false); setClass(el, 'long-pop', true);
    setTimeout(() => { setClass(el, 'long-pop', false); }, 420);
    haptic(18);
    if (el.getAttribute('data-long') === 'sched') { openSched(el.getAttribute('data-id')); }
    else { openPicker(el.getAttribute('data-date'), el.getAttribute('data-slot')); }
  }
  function startHold(el, x, y) {
    endHold();
    longPress.el = el; longPress.x = x; longPress.y = y;
    setClass(el, 'holding', true);
    longPress.timer = setTimeout(() => { longPress.el = null; fireLong(el); }, 550);
  }
  // Ein Finger, eine Geste. Nach der Richtungsentscheidung können Scrollen,
  // langes Drücken, Einstellungen und Tabwechsel einander nicht überholen.
  let touch = null;
  const GAP = 16, PULL_AT = 64;
  function blocked() {
    return state.cookId || !$('#ambient').hidden ||
      document.querySelector('.modal:not([hidden]),.alarm:not([hidden]),#timerPanel:not([hidden])');
  }
  function scrollsSideways(el) {
    for (; el && el !== document.body; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 2 && ['auto', 'scroll'].includes(getComputedStyle(el).overflowX)) { return true; }
    }
    return false;
  }
  function pullShow(d) {
    const gear = $('#pullGear');
    gear.style.transition = d ? 'none' : 'transform .25s ease, opacity .25s ease';
    gear.style.transform = d ? `translate3d(0,${d - 60}px,0) rotate(${d * 3}deg)` : '';
    gear.style.opacity = d ? String(Math.min(1, d / 30)) : '';
    setClass(gear, 'ready', d >= PULL_AT);
  }
  function beginSwipe(g, dir) {
    // Visuelle Reihenfolge: am Handy liegt das Haus in der Mitte.
    const tabs = $$('.tabs .tab').filter(b => b.getClientRects().length)
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const i = tabs.findIndex(b => b.classList.contains('active'));
    g.dir = dir;
    g.cur = $(`#view-${state.view}`);
    g.next = i >= 0 && tabs[i + dir] ? $(`#view-${tabs[i + dir].dataset.view}`) : null;
    // Das CSS-Einblenden schreibt selbst transform und würde den ersten
    // Teil der Bewegung überdecken. Es soll auch nach dem Loslassen nicht neu starten.
    function prepare(el) {
      el.getAnimations().filter(a => a.animationName === 'viewIn').forEach(a => a.cancel());
      el.style.willChange = 'transform';
    }
    prepare(g.cur);
    const r = g.cur.getBoundingClientRect();
    g.width = r.width;
    if (g.next) {
      // Das Ziel wie nach setView bei scrollY=0 ausrichten. Die aktive
      // Seite bleibt im Dokumentfluss, damit Abbrechen die Position behält.
      const top = r.top + window.scrollY;
      Object.assign(g.next.style, { position: 'fixed', top: `${top}px`,
        left: `${r.left}px`, width: `${r.width}px`, zIndex: '1',
        transform: `translate3d(${dir * (g.width + GAP)}px,0,0)` });
      g.next.inert = true;
      g.next.hidden = false;
      prepare(g.next);
      fitDashboard(g.next.dataset.view, top);
    }
  }
  function paint(g, dx) {
    g.cur.style.transform = `translate3d(${dx}px,0,0)`;
    if (g.next) { g.next.style.transform = `translate3d(${dx + g.dir * (g.width + GAP)}px,0,0)`; }
  }
  function finish(g, switchTab) {
    if (g !== touch) { return; }
    touch = null;
    clearTimeout(g.timer);
    cancelAnimationFrame(g.frame);
    if (g.pull) { pullShow(0); }
    if (!g.cur) { return; }
    g.cur.style.transform = g.cur.style.willChange = g.cur.style.transition = '';
    if (g.next) {
      const go = switchTab && !blocked();
      g.next.hidden = !go;
      g.next.inert = false;
      ['transform', 'willChange', 'transition', 'position', 'top', 'left', 'width', 'zIndex']
        .forEach(prop => { g.next.style[prop] = ''; });
      if (go) { setView(g.next.dataset.view); }
    }
  }
  function release(g, dx) {
    cancelAnimationFrame(g.frame);
    const distance = -dx * g.dir;
    const flick = performance.now() - g.time < 90 && -g.v * g.dir > 0.5;
    g.go = !!g.next && (distance > Math.min(g.width * 0.25, 165) || (distance > 42 && flick));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(g, g.go); return; }
    const ease = 'transform .19s cubic-bezier(.2,.8,.2,1)';
    g.cur.style.transition = ease;
    if (g.next) { g.next.style.transition = ease; }
    paint(g, g.go ? -g.dir * (g.width + GAP) : 0);
    g.timer = setTimeout(() => finish(g, g.go), 200);
  }
  cancelTouch = () => {
    endHold();
    if (touch) { finish(touch, false); }
  };
  document.addEventListener('touchstart', e => {
    longPress.touchAt = Date.now();
    longPress.until = 0;
    // Bei schnellem Weiterwischen den vorherigen Wechsel sofort beenden.
    if (touch && touch.timer) { finish(touch, touch.go); }
    cancelTouch();
    if (e.touches.length !== 1 || blocked() || window.visualViewport?.scale > 1) { return; }
    const t = e.touches[0], target = e.target;
    if (!target.closest || !target.closest('main') || target.closest('input,textarea,select,[contenteditable]') ||
      t.clientX < 24 || t.clientX > window.innerWidth - 24 || scrollsSideways(target)) { return; }
    touch = { x: t.clientX, y: t.clientY, lastX: t.clientX, time: performance.now(), v: 0,
      canPull: window.innerWidth <= 700 && window.scrollY <= 0 };
    const el = longTarget(e);
    if (el && el.isConnected && !el.closest('[hidden]')) { startHold(el, t.clientX, t.clientY); }
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    const g = touch;
    if (!g || g.timer) { return; }
    if (e.touches.length !== 1 || !e.cancelable) { cancelTouch(); return; }
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (!g.cur && !g.pull) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) { return; }
      endHold();
      if (blocked()) { cancelTouch(); return; }
      if (Math.abs(dx) > Math.abs(dy) * 1.3) { beginSwipe(g, dx < 0 ? 1 : -1); }
      else if (g.canPull && dy > Math.abs(dx) * 1.5 && window.scrollY <= 0) { g.pull = true; }
      else { cancelTouch(); return; } // Vertikal und diagonal bleiben beim Browser.
    }
    e.preventDefault();
    if (g.pull) {
      g.d = Math.max(0, Math.min(dy * 0.55, 96));
      pullShow(g.d);
      return;
    }
    const now = performance.now();
    g.v = (t.clientX - g.lastX) / Math.max(1, now - g.time);
    g.lastX = t.clientX;
    g.time = now;
    g.dx = g.next && g.dir * dx < 0 ? dx : dx * 0.2;
    if (!g.frame) { g.frame = requestAnimationFrame(() => { g.frame = 0; paint(g, g.dx); }); }
  }, { passive: false });
  document.addEventListener('touchend', e => {
    endHold();
    const g = touch;
    if (!g || g.timer) { return; }
    if (!g.cur && !g.pull) { cancelTouch(); return; }
    // Nur den synthetischen Klick dieser Geste stoppen. Der nächste echte
    // Tipp (z. B. auf einen Tab) soll ohne globale Sperrzeit funktionieren.
    if (e.cancelable) { e.preventDefault(); }
    if (blocked() || !e.changedTouches.length) { cancelTouch(); return; }
    if (g.pull) {
      cancelTouch();
      if (g.d >= PULL_AT) { actions['sync-open'](); }
    } else { release(g, e.changedTouches[0].clientX - g.x); }
  }, { passive: false });
  document.addEventListener('touchcancel', cancelTouch);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelTouch(); } });
  window.addEventListener('blur', cancelTouch);
  window.addEventListener('orientationchange', cancelTouch);
  window.addEventListener('resize', cancelTouch);
  // Wetter-Blatt: Tipp auf den abgedunkelten Hintergrund schließt es
  $('#wxModal').addEventListener('click', e => { if (e.target === e.currentTarget && actions['wx-close']) { actions['wx-close'](); } }, false);
  // Maus (Desktop): gedrückt halten wie auf dem Tablet
  document.addEventListener('mousedown', e => {
    if (Date.now() - longPress.touchAt < 800 || e.button !== 0) { return; }
    const el = longTarget(e);
    if (el) { startHold(el, e.clientX, e.clientY); }
  }, false);
  document.addEventListener('mouseup', () => { if (Date.now() - longPress.touchAt > 800) { endHold(); } }, false);
  document.addEventListener('mousemove', e => {
    if (longPress.el && Date.now() - longPress.touchAt > 800 && (Math.abs(e.clientX - longPress.x) > 10 || Math.abs(e.clientY - longPress.y) > 10)) { endHold(); }
  }, false);
  document.addEventListener('contextmenu', e => {
    const el = longTarget(e);
    if (el) {
      e.preventDefault();
      if ((!touch || (!touch.cur && !touch.pull)) && Date.now() > longPress.until) { fireLong(el); }
    }
  }, false);
  document.addEventListener('click', e => {
    if (Date.now() < longPress.until) { e.preventDefault(); return; }
    let t = e.target;
    if (t && t.nodeType !== 1) { t = t.parentNode; }
    const el = t && t.closest ? t.closest('[data-action]') : null;
    if (!el || el.disabled) { return; }
    const fn = actions[el.getAttribute('data-action')];
    if (fn) { fn(el, e); }
  }, false);
  document.addEventListener('keydown', e => {
    const k = e.key;
    const c = e.keyCode;
    const t = e.target;
    const isEsc = k === 'Escape' || k === 'Esc' || c === 27;
    const isEnter = k === 'Enter' || c === 13;
    const isSpace = k === ' ' || k === 'Spacebar' || c === 32;
    markActivity();
    if (ambientOn) { exitAmbient(); e.preventDefault(); return; }
    if (isEnter && t && (t.id === 'evTitle' || t.id === 'evDate' || t.id === 'evTime' || t.id === 'evEnd')) { e.preventDefault(); saveEventFromEditor(); return; }
    if (isEnter && t && (t.id === 'seQty' || t.id === 'seName')) { e.preventDefault(); saveShopEdit(); return; }
    if (isEnter && t && (t.id === 'syUrl' || t.id === 'syKey')) { e.preventDefault(); saveSyncSettings(); return; }
    if (isEnter && t && t.id === 'famInput') { e.preventDefault(); applyFamInput(); return; }
    if (isEnter && t && t.id === 'wxInput') { e.preventDefault(); wxSearch(); return; }
    if (isEsc) { closeTop(); }
    if ((isEnter || isSpace) && t && t.matches && t.matches('li.step')) { e.preventDefault(); t.click(); }
    if (isEnter && t && (t.id === 'customMin' || t.id === 'customLabel')) { actions['timer-custom'](); }
    if (isEnter && t && t.id === 'shopInput') { e.preventDefault(); shopAdd(); }
  }, false);
  function closeTop() {
      if (!$('#wxModal').hidden) { closeWeather(); }
      else if (!$('#pickModal').hidden) { closePicker(); }
      else if (!$('#schedModal').hidden) { closeSched(); }
      else if (!$('#syncModal').hidden) { closeSyncSettings(); }
      else if (!$('#ioModal').hidden) { closeIO(); }
      else if (!$('#histModal').hidden) { closeHist(); }
      else if (!$('#recModal').hidden) { closeRecEditor(); }
      else if (!$('#shopModal').hidden) { closeShopEdit(); }
      else if (!$('#evModal').hidden) { closeEventEditor(); }
      else if (!$('#modal').hidden) { closeModal(); }
      else if (alarms.length) { dismissAlarm(false); }
      else if (!$('#timerPanel').hidden) { closeTimerPanel(); }
      else if (state.cookId) { closeCook(); }
  }
  initDialogs(closeTop);
  document.addEventListener('change', e => {
    const t = e.target;
    if (t.matches('.recipe-variant')) { chooseVariant(t); return; }
    if (t.id === 'impFile' && t.files && t.files[0]) {
      const reader = new FileReader();
      reader.onload = () => { $('#impText').value = String(reader.result || ''); if (importData(reader.result)) { $('#impText').value = ''; renderIO(); } };
      reader.onerror = () => { toast('Datei konnte nicht gelesen werden.'); };
      reader.readAsText(t.files[0]);
      t.value = '';
    } else if (t.id === 'exportArchive') {
      state.exportArchive = t.checked; updateExportPreview();
    }
  }, false);
  $('#search').addEventListener('input', e => { state.query = e.target.value; renderBook(); }, false);
  $('#pkSearch').addEventListener('input', e => { pickUi.query = e.target.value; renderPicker(); }, false);
  // iOS: :active-Zustände aktivieren, Aktivität für den Ruhemodus merken, Audio entsperren
  document.addEventListener('touchstart', markActivity, false);
  document.addEventListener('touchmove', markActivity, false);
  document.addEventListener('mousemove', markActivity, false);
  document.addEventListener('wheel', markActivity, false);
  document.addEventListener('input', markActivity, false);
  document.addEventListener('scroll', markActivity, true);
  document.addEventListener('touchend', onUserGesture, false);
  document.addEventListener('mousedown', onUserGesture, false);
  // Kochmodus: Zurück schließt ihn – aber nicht, wenn nur ein Fenster darüber geschlossen wurde
  window.addEventListener('popstate', () => { if (state.cookId && !(history.state && history.state.cook)) { hideCook(); } }, false);
  // Die Navigation kann im Hochformat umbrechen. Auch ein laufender Timer ändert ihre Höhe.
  const topbar = $('.topbar');
  function measureTopbar() {
    document.documentElement.style.setProperty('--topbar-height', `${Math.ceil(topbar.getBoundingClientRect().height)}px`);
    fitDashboard();
  }
  measureTopbar();
  new ResizeObserver(measureTopbar).observe(topbar);
  let fitT = null;
  function refit() { clearTimeout(fitT); fitT = setTimeout(fitDashboard, 120); }
  window.addEventListener('resize', refit, false);
  window.addEventListener('orientationchange', refit, false);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') { return; }
    if (wakeWanted && !wakeLock) { acquireWake(); }
    tickTimers(); tickClock();
    if (Date.now() - state.lastAttempt > 5 * 60000) { loadPlan(); } else { syncNow(); }
  }, false);
  document.addEventListener('fullscreenchange', updateFsUI, false);
  document.addEventListener('webkitfullscreenchange', updateFsUI, false);
  window.addEventListener('online', () => { loadPlan(); }, false);
  // Änderungen aus einem anderen Tab desselben Geräts übernehmen
  window.addEventListener('storage', e => { if (e.key && SYNC_WATCH[e.key]) { if (e.key === LS.myRecipes) { rebuildRecipes(); } renderAll(); } }, false);
}

/* =========================================================
   Start
   ========================================================= */
function init() {
  $$('[data-icon]').forEach(i => { i.outerHTML = ico(i.getAttribute('data-icon')); });
  if (!fsRequest) { $('#fsBtn').hidden = true; } else { updateFsUI(); }
  if (history.state && history.state.cook) { history.replaceState(null, ''); }
  registerSW();
  setClass(document.body, 'v-today', true);
  updateSeason();
  updateAmbientPhoto();

  state.archive = store.get(LS.archive, {}) || {};
  state.cal.mode = store.get(LS.calMode, 'week') === 'month' ? 'month' : 'week';
  const cached = store.get(LS.plan, null);
  let shown = false;
  if (cached && cached.data) {
    try { applyPlan(cached.data, 'cache', cached.fetchedAt); shown = true; } catch (e) { /* defekter Cache */ }
  }
  if (!shown) { rebuildRecipes(); state.loading = true; renderAll(); state.loading = false; }

  bindEvents();
  tickClock();setInterval(tickClock, 1000);
  renderTimerList();tickTimers();setInterval(tickTimers, 250);
  updateWakeUI();if (wakeWanted) { acquireWake(); }
  loadPlan();
  setInterval(() => { loadPlan(); }, 30 * 60000);
  loadWeather();
  setInterval(loadWeather, 30 * 60000);
  // Geräte-Sync: Status zeigen, alle 30 Sekunden im Hintergrund abgleichen (erster Abgleich nach dem Laden des Plans)
  disarmSyncOff();
  setSyncStatus(getSyncCfg() ? 'connecting' : 'off');
  handleSetupHash();
  window.addEventListener('hashchange', handleSetupHash, false);
  setInterval(() => { if (document.visibilityState !== 'hidden') { syncNow(); } }, 30000);
}
// Zu alte Browser bekommen nur den Hinweis aus index.html
if (!window.__kuecheOld) try { init(); bootOk(); if (nativeBridge) { postTimersNative(); nativePost({ type: 'wake', on: wakeWanted }); } } catch (e) { console.error(e); if (window.__kuecheBootFail) { window.__kuecheBootFail(); } }

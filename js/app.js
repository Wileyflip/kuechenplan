/* Küchen-App · app.js – Einstieg: Status, Uhr, Rendern, Ereignisse, Start */
// Reihenfolge: Grundlagen zuerst (util hängt von keinem anderen Modul ab)
import { initDialogs } from './dialogs.js';
import { $, $$, LS, SYNC_WATCH, fmtTop, ico, pad, setClass, store, toast, todayISO, todayIndex } from './util.js';
import { applyPlan, loadPlan, rebuildRecipes, shiftWeekKey, state, toggleFav, weekOffsetOf } from './state.js';
import { fitDashboard, planStatusText, renderBook, renderToday, renderWeek } from './views.js';
import { closeCook, hideCook, openCook, resetCook, setFactor, toggleCooked, toggleIng, toggleStep } from './cook.js';
import { archAddToList, archRepeat, closeModal, closeShopEdit, copyText, modalSelect, openShopEdit, renderShop, restoreShopEdit, saveShopEdit, shopAdd, shopCheck, shopCopy, shopDay, shopHide, shopQuick, shopReset, shopRestore, shopUi, shopViewWeek, stdDel, stdRemember, stdRestore, stdToggle } from './shopping.js';
import { closeHist, closeIO, closePicker, closeRecEditor, closeSched, deleteMyRecipe, deleteRecEditor, downloadBackup, downloadExport, exportText, histUi, importData, loadHist, openHist, openIO, openPicker, openRecEditor, openSched, pickRevert, pickSet, pickUi, planClear, planCopyPrev, planRevert, planSuggest, planUi, renderEdit, renderHist, renderIO, renderPicker, renderSched, restoreSnapshot, saveRecEditor, schedSet, schedUi, trashRestore, updateExportPreview } from './planner.js';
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
function setView(v) {
  if (state.cookId) { closeCook(); }
  closeTimerPanel();
  state.view = v;
  ['today', 'week', 'book', 'shop', 'cal', 'edit'].forEach(n => { setClass(document.body, `v-${n}`, n === v); });
  // Reste einer abgebrochenen Wischgeste entfernen (sonst bleibt eine Ansicht verschoben/überlagert)
  $$('.view').forEach(s => { ['transform', 'transition', 'willChange', 'position', 'top', 'left', 'width', 'height', 'overflow', 'zIndex', 'pointerEvents', 'margin'].forEach(k => { s.style[k] = ''; }); });
  $$('.view').forEach(s => { s.hidden = s.getAttribute('data-view') !== v; });
  // „Planen“ ist eine Unterseite vom Wochenplan: dort bleibt der Wochenplan-Tab markiert
  $$('.tab').forEach(t => { const tv = t.getAttribute('data-view'); const on = tv === v || (v === 'edit' && tv === 'week'); setClass(t, 'active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
  if (v === 'shop') { renderShop(); }
  if (v === 'cal') { renderCal(); }
  if (v === 'week') { renderWeek(); }
  window.scrollTo(0, 0);
  if (v === 'today' || v === 'week') { fitDashboard(); }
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
  if (t !== state.today) { state.today = t; state.dayIndex = todayIndex(); state.weekOffset = 0; state.quoteOffset = 0; updateSeason(); renderAll(); }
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
const actions = {
  'view': function (el) { setView(el.getAttribute('data-view')); },
  'day-prev': function () { if (state.dayIndex > 0) { state.dayIndex--; } else { state.weekOffset--; state.dayIndex = 6; } renderToday(); },
  'day-next': function () { if (state.dayIndex < 6) { state.dayIndex++; } else { state.weekOffset++; state.dayIndex = 0; } renderToday(); },
  'day-today': function () { state.dayIndex = todayIndex(); state.weekOffset = 0; renderToday(); },
  'week-prev': function () { state.weekOffset--; renderToday(); renderWeek(); },
  'week-next': function () { state.weekOffset++; renderToday(); renderWeek(); },
  'week-now': function () { state.weekOffset = 0; state.dayIndex = todayIndex(); renderToday(); renderWeek(); },
  'plan-week': function (el) { state.planWeekOffset = weekOffsetOf(el.getAttribute('data-week')); setView('edit'); renderEdit(); },
  'plan-w-prev': function () { state.planWeekOffset = (state.planWeekOffset || 0) - 1; planUi.armed = null; renderEdit(); },
  'plan-w-next': function () { state.planWeekOffset = (state.planWeekOffset || 0) + 1; planUi.armed = null; renderEdit(); },
  'plan-w-now': function () { state.planWeekOffset = 0; planUi.armed = null; renderEdit(); },
  'plan-copy': function (el) { planCopyPrev(el.getAttribute('data-week'), false); },
  'plan-copy-direct': function (el) { planCopyPrev(el.getAttribute('data-week'), true); },
  'plan-suggest': function (el) { planSuggest(el.getAttribute('data-week')); },
  'plan-clear': function (el) { planClear(el.getAttribute('data-week')); },
  'plan-revert': function (el) { planRevert(el.getAttribute('data-week')); },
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
  function longTarget(e) { let t = e.target; if (t && t.nodeType !== 1) { t = t.parentNode; } if (t && t.closest && t.closest('.mh-edit,.fav,.rc-plan')) { return null; } return t && t.closest ? t.closest('[data-long]') : null; }
  function endHold() { clearTimeout(longPress.timer); if (longPress.el) { setClass(longPress.el, 'holding', false); longPress.el = null; } }
  function fireLong(el) {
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
  document.addEventListener('touchstart', e => {
    longPress.touchAt = Date.now();
    const el = longTarget(e);
    const t = e.touches && e.touches[0];
    if (el && t) { startHold(el, t.clientX, t.clientY); } else { endHold(); }
  }, false);
  document.addEventListener('touchmove', e => {
    const t = e.touches && e.touches[0];
    if (longPress.el && t && (Math.abs(t.clientX - longPress.x) > 10 || Math.abs(t.clientY - longPress.y) > 10)) { endHold(); }
  }, false);
  ['touchend', 'touchcancel'].forEach(n => { document.addEventListener(n, endHold, false); });
  // Wischen zwischen den Ansichten (Start, Wochenplan, Rezepte, Einkauf, Kalender – „Planen“ öffnet man über den Wochenplan)
  // Die neue Ansicht folgt dem Finger und schaut schon beim Wischen von der Seite herein.
  const swipe = { x: 0, y: 0, ok: false, drag: false, busy: false, dir: 0, w: 0, cur: null, nb: null, next: '', lastX: 0, lastT: 0, v: 0 };
  const GAP = 16;
  function scrollsSideways(el) {
    for (; el && el !== document.body; el = el.parentNode) {
      if (el.nodeType !== 1) { continue; }
      if (el.scrollWidth > el.clientWidth + 2) {
        const ox = getComputedStyle(el).overflowX;
        if (ox === 'auto' || ox === 'scroll') { return true; }
      }
    }
    return false;
  }
  // Reihenfolge wie auf dem Bildschirm (am iPhone steht das Haus in der Mitte)
  function viewOrder() { return $$('.tabs .tab').filter(b => b.getClientRects().length).map(b => [b.getBoundingClientRect().left, b.getAttribute('data-view')]).sort((a, b) => a[0] - b[0]).map(x => x[1]); }
  function swipeBegin(dir) {
    const order = viewOrder();
    const i = order.indexOf(state.view);
    swipe.dir = dir;
    swipe.cur = document.querySelector(`.view[data-view="${state.view}"]`);
    swipe.next = i < 0 ? '' : (order[i + dir] || '');
    swipe.nb = swipe.next ? document.querySelector(`.view[data-view="${swipe.next}"]`) : null;
    if (!swipe.cur) { return; }
    const r = swipe.cur.getBoundingClientRect();
    swipe.w = r.width;
    swipe.cur.style.willChange = 'transform';
    swipe.cur.style.transition = 'none';
    if (swipe.nb) {
      // Inhalt ist schon gerendert (renderAll) – hier nichts neu aufbauen, sonst ruckelt der Start
      const bar = document.querySelector('.topbar');
      const top = Math.max(bar ? bar.getBoundingClientRect().bottom : 0, r.top);
      const st = swipe.nb.style;
      st.position = 'fixed'; st.top = `${top}px`; st.left = `${r.left}px`; st.width = `${r.width}px`;
      st.height = `${window.innerHeight - top}px`; st.overflow = 'hidden'; st.zIndex = '1'; st.pointerEvents = 'none';
      st.willChange = 'transform'; st.transition = 'none'; st.margin = '0';
      swipe.nb.hidden = false;
    }
  }
  let swipeRaf = 0, swipeDx = 0;
  function swipePaint() {
    swipeRaf = 0;
    if (!swipe.drag) { return; }
    let d = swipeDx;
    if (!swipe.nb || (swipe.dir === 1 && d > 0) || (swipe.dir === -1 && d < 0)) { d = d * 0.25; }   // Gummiband
    if (swipe.cur) { swipe.cur.style.transform = `translate3d(${d}px,0,0)`; }
    if (swipe.nb) { swipe.nb.style.transform = `translate3d(${d + swipe.dir * (swipe.w + GAP)}px,0,0)`; }
  }
  function swipeMove(dx) {
    swipeDx = dx;
    if (!swipeRaf) { swipeRaf = requestAnimationFrame(swipePaint); }   // höchstens einmal pro Bild zeichnen
  }
  function swipeClear(el) {
    if (!el) { return; }
    ['transform', 'transition', 'willChange', 'position', 'top', 'left', 'width', 'height', 'overflow', 'zIndex', 'pointerEvents', 'margin'].forEach(k => { el.style[k] = ''; });
  }
  function swipeEnd(dx) {
    if (swipeRaf) { cancelAnimationFrame(swipeRaf); swipeRaf = 0; }
    const cur = swipe.cur, nb = swipe.nb, dir = swipe.dir, next = swipe.next;
    const go = !!nb && dx * dir < 0 && (Math.abs(dx) > swipe.w * 0.33 || (Math.abs(dx) > 40 && Math.abs(swipe.v) > 0.45));
    const ease = 'transform .26s cubic-bezier(.2,.8,.2,1)';
    swipe.busy = true;
    if (cur) { cur.style.transition = ease; cur.style.transform = go ? `translate3d(${-dir * (swipe.w + GAP)}px,0,0)` : 'translate3d(0,0,0)'; }
    if (nb) { nb.style.transition = ease; nb.style.transform = go ? 'translate3d(0,0,0)' : `translate3d(${dir * (swipe.w + GAP)}px,0,0)`; }
    longPress.until = Date.now() + 400;                                  // kein versehentlicher Tipp danach
    setTimeout(() => {
      swipeClear(cur); swipeClear(nb);
      if (go) { if (state.view !== next) { setView(next); } } else if (nb && state.view !== next) { nb.hidden = true; }
      swipe.busy = false;
    }, 270);
  }
  function swipeAbort() { if (swipe.drag) { swipe.drag = false; swipe.ok = false; swipeEnd(0); } }
  document.addEventListener('touchstart', e => {
    const t = e.touches && e.touches[0];
    if (swipe.drag) { swipeAbort(); return; }       // neue Berührung mitten in der Geste: zurückfedern statt hängen bleiben
    swipe.ok = false; swipe.drag = false;
    if (!t || e.touches.length !== 1 || swipe.busy) { return; }
    const w = window.innerWidth;
    if (t.clientX < 24 || t.clientX > w - 24) { return; }            // Ränder: System-Gesten
    const tg = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentNode;
    if (!tg || !tg.closest || !tg.closest('main')) { return; }
    if (tg.closest('input,textarea,select,[contenteditable]')) { return; }
    if (state.cookId || !$('#ambient').hidden || document.querySelector('.modal:not([hidden]),.alarm:not([hidden]),#timerPanel:not([hidden])')) { return; }
    if (scrollsSideways(tg)) { return; }
    swipe.x = t.clientX; swipe.y = t.clientY; swipe.lastX = t.clientX; swipe.lastT = Date.now(); swipe.v = 0; swipe.ok = true;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!swipe.ok) { return; }
    const t = e.touches && e.touches[0];
    if (!t || e.touches.length !== 1) { swipeAbort(); return; }
    const dx = t.clientX - swipe.x, dy = t.clientY - swipe.y;
    if (!swipe.drag) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe.ok = false; return; }   // senkrecht: normal scrollen
      if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.2) { return; }
      swipe.drag = true; endHold();
      swipeBegin(dx < 0 ? 1 : -1);
    }
    if (e.cancelable) { e.preventDefault(); }
    const now = Date.now();
    if (now > swipe.lastT) { swipe.v = (t.clientX - swipe.lastX) / (now - swipe.lastT); }
    swipe.lastX = t.clientX; swipe.lastT = now;
    swipeMove(dx);
  }, { passive: false });
  document.addEventListener('touchend', e => {
    if (!swipe.ok || !swipe.drag) { swipe.ok = false; return; }
    swipe.ok = false; swipe.drag = false;
    const t = e.changedTouches && e.changedTouches[0];
    swipeEnd(t ? t.clientX - swipe.x : 0);
  }, false);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { swipeAbort(); } }, false);
  window.addEventListener('blur', swipeAbort, false);
  document.addEventListener('touchcancel', () => {
    if (!swipe.drag) { swipe.ok = false; return; }
    swipe.ok = false; swipe.drag = false; swipeEnd(0);
  }, false);
  // iPhone: Einstellungen per Herunterziehen ganz oben – ein Zahnrad gleitet von oben herein
  const pull = { x: 0, y: 0, on: false, d: 0 };
  const PULL_AT = 64;
  function pullShow(d) {
    const g = $('#pullGear');
    if (!g) { return; }
    g.style.transition = 'none';
    g.style.transform = `translate3d(0,${d - 60}px,0) rotate(${d * 3}deg)`;
    g.style.opacity = String(Math.min(1, d / 30));
    setClass(g, 'ready', d >= PULL_AT);
  }
  function pullReset() {
    const g = $('#pullGear');
    pull.on = false; pull.d = 0;
    if (!g) { return; }
    g.style.transition = 'transform .25s ease, opacity .25s ease';
    g.style.transform = ''; g.style.opacity = ''; setClass(g, 'ready', false);
  }
  document.addEventListener('touchstart', e => {
    const t = e.touches && e.touches[0];
    pull.on = false;
    if (!t || e.touches.length !== 1 || window.innerWidth > 700 || window.scrollY > 0) { return; }
    if (state.cookId || !$('#ambient').hidden || document.querySelector('.modal:not([hidden]),.alarm:not([hidden]),#timerPanel:not([hidden])')) { return; }
    pull.x = t.clientX; pull.y = t.clientY; pull.d = 0; pull.on = true;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!pull.on) { return; }
    const t = e.touches && e.touches[0];
    if (!t) { return; }
    const dy = t.clientY - pull.y, dx = t.clientX - pull.x;
    if (dy < 0 || swipe.drag || (Math.abs(dx) > 12 && Math.abs(dx) > dy) || window.scrollY > 4) { if (pull.d) { pullReset(); } pull.on = false; return; }
    pull.d = Math.min(dy * 0.55, 96);
    pullShow(pull.d);
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!pull.on) { return; }
    const go = pull.d >= PULL_AT;
    pullReset();
    if (go) { longPress.until = Date.now() + 400; actions['sync-open'](); }
  }, false);
  document.addEventListener('touchcancel', () => { if (pull.on) { pullReset(); } }, false);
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
    if (el) { e.preventDefault(); endHold(); if (Date.now() > longPress.until) { fireLong(el); } }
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
// Einmaliger Hinweis am iPhone, wo die Einstellungen jetzt sind
function pullHint() {
  if (window.innerWidth > 700) { return; }
  try {
    if (localStorage.getItem('kueche.pullhint.v1')) { return; }
    localStorage.setItem('kueche.pullhint.v1', '1');
  } catch (e) { return; }
  setTimeout(() => { toast('Tipp: Einstellungen – ganz oben nach unten ziehen.', 6000); }, 2500);
}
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

  bindEvents(); pullHint();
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

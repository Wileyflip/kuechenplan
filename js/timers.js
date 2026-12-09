/* Küchen-App · timers.js – iOS-App-Brücke, Küchen-Timer, Alarm, Display wach, Vollbild, Service Worker */
import { $, $$, LS, esc, ico, pad, setClass, store, toast, uid } from './util.js';
import { state } from './state.js';
import { bi } from './views.js';
import { renderEdit } from './planner.js';
import { ambientOn, exitAmbient } from './ambient.js';

/* =========================================================
   Brücke zur iOS-App (nur wenn die Seite in der App-Hülle „Küchenplan“ läuft)
   ---------------------------------------------------------
   Die App stellt window.webkit.messageHandlers.kueche bereit und übernimmt:
   Timer-Alarm bei gesperrtem Gerät, Display an, Haptik, Dateien teilen.
   ========================================================= */
export var nativeBridge = (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.kueche) || null;
export function nativePost(msg) { if (!nativeBridge) { return; } try { nativeBridge.postMessage(msg); } catch (e) { /* egal */ } }
if (nativeBridge) { document.documentElement.className += ' native-app'; }

/* =========================================================
   Küchen-Timer
   ========================================================= */
export let timers = (store.get(LS.timers, []) || []).filter(t => t && !t.done);
let audioCtx = null;
let audioUnlocked = false;
function saveTimers() { store.set(LS.timers, timers); postTimersNative(); }
// die App plant für jeden laufenden Timer eine Mitteilung – klingelt auch bei gesperrtem Gerät
export function postTimersNative() {
  if (!nativeBridge) { return; }
  nativePost({ type: 'timers', list: timers.filter(t => !t.paused && !t.done).map(t => ({
    id: t.id,
    label: t.label,
    endAt: t.endAt
  })) });
}
export function remOf(t) { return t.paused ? t.remaining : Math.max(0, t.endAt - Date.now()); }
export function fmtDur(ms) {
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
function findTimer(id) { for (let i = 0; i < timers.length; i++) { if (timers[i].id === id) { return timers[i]; } } return null; }

/* iOS/Safari: Web Audio muss in einem Tipp-Ereignis entsperrt werden.
   audioSession „playback“ (iOS 17+): Ton auch bei eingeschaltetem Lautlos-Schalter. */
export function ensureAudio() {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') { navigator.audioSession.type = 'playback'; }
  } catch (e) { /* ältere Geräte */ }
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { audioCtx = new AC(); }
    }
    if (!audioCtx) { return; }
    if (audioCtx.state === 'suspended' && audioCtx.resume) { audioCtx.resume(); }
    if (!audioUnlocked) {
      const buf = audioCtx.createBuffer(1, 1, 22050);
      const src = audioCtx.createBufferSource();
      src.buffer = buf;src.connect(audioCtx.destination);
      if (src.start) { src.start(0); } else if (src.noteOn) { src.noteOn(0); }
      audioUnlocked = true;
    }
  } catch (e) { /* kein Audio */ }
}

/* ---------- Timer-Töne (alle unter 1,2 s, weil der Alarm alle 1,3 s wiederholt) ---------- */
function tone(t0, freq, start, dur, type, vol, freqEnd) {
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t0 + start);
  if (freqEnd) { o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + start + dur); }
  g.gain.setValueAtTime(0.0001, t0 + start);
  g.gain.exponentialRampToValueAtTime(vol || 0.8, t0 + start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
  o.connect(g); g.connect(audioCtx.destination);
  o.start(t0 + start); o.stop(t0 + start + dur + 0.02);
}
export const TONES = {
  klassisch: { name: 'Klassisch', play(t0) { [[0, 880], [0.22, 880], [0.44, 1320]].forEach(b => tone(t0, b[1], b[0], 0.19, 'triangle', 0.9)); } },
  glocke: { name: 'Glocke', play(t0) { [0, 0.55].forEach(s => { tone(t0, 1046, s, 0.55, 'sine', 0.8); tone(t0, 2093, s, 0.35, 'sine', 0.25); tone(t0, 3136, s, 0.2, 'sine', 0.12); }); } },
  sanft: { name: 'Sanft', play(t0) { [[0, 523], [0.18, 659], [0.36, 784], [0.6, 1046]].forEach(b => tone(t0, b[1], b[0], 0.45, 'sine', 0.7)); } },
  wecker: { name: 'Küchenwecker', play(t0) { for (let i = 0; i < 14; i++) { tone(t0, 1400, i * 0.07, 0.045, 'square', 0.35); } } },
  vogel: { name: 'Vogel', play(t0) { [0, 0.2, 0.4].forEach(s => tone(t0, 2000, s, 0.13, 'sine', 0.6, 3300)); } }
};
export function currentTone() { const k = store.get(LS.tone, 'klassisch'); return TONES[k] ? k : 'klassisch'; }
export function beep(kind) {
  if (!audioCtx) { return; }
  const play = () => { try { TONES[kind && TONES[kind] ? kind : currentTone()].play(audioCtx.currentTime + 0.02); } catch (e) { /* kein Audio */ } };
  if (audioCtx.state === 'suspended' && audioCtx.resume) { audioCtx.resume().then(play, play); } else { play(); }
}
export function pickTone(kind) {
  if (!TONES[kind]) { return; }
  store.set(LS.tone, kind);
  ensureAudio(); beep(kind);
  renderTonePicker();
}
export function renderTonePicker() {
  const el = $('#tonePick');
  if (!el) { return; }
  const cur = currentTone();
  el.innerHTML = Object.keys(TONES).map(k => `<button class="chip${k === cur ? ' active' : ''}" data-action="tone-pick" data-tone="${k}">${TONES[k].name}</button>`).join('');
}

export function addTimer(min, label, silent) {
  ensureAudio();
  if (!(min > 0)) { toast('Bitte eine gültige Minutenzahl eingeben.'); return; }
  const ms = Math.round(min * 60000);
  const t = { id: uid(), label: label || (`Timer ${String(min).replace('.', ',')} Min.`), total: ms, endAt: Date.now() + ms, remaining: ms, paused: false, done: false };
  timers.push(t); saveTimers(); renderTimerList(); updateTimerDisplays();
  if (!silent) { toast(`⏱ ${t.label} – läuft (${fmtDur(ms)})`); }
}
export function timerAction(id, kind) {
  const t = findTimer(id); if (!t) { return; }
  if (kind === 'add') { if (t.paused) { t.remaining += 60000; } else { t.endAt += 60000; } t.total += 60000; }
  if (kind === 'toggle') {
    if (t.paused) { t.endAt = Date.now() + t.remaining; t.paused = false; }
    else { t.remaining = Math.max(0, t.endAt - Date.now()); t.paused = true; }
  }
  if (kind === 'cancel') { timers = timers.filter(x => x.id !== id); }
  saveTimers(); renderTimerList(); updateTimerDisplays();
}
export function renderTimerList() {
  const list = $('#timerList');
  if (!timers.length) { list.innerHTML = '<p class="muted tp-empty">Keine Timer aktiv.</p>'; return; }
  list.innerHTML = timers.map(t => {
    const r = remOf(t);
    return `<div class="tl-item${t.paused ? ' paused' : ''}"><div class="tl-info"><div class="tl-label">${esc(t.label)}${t.paused ? ' · pausiert' : ''}</div><div class="tl-time" data-tdisp="${t.id}">${fmtDur(r)}</div><div class="tl-bar"><i data-tbar="${t.id}" style="width:${Math.min(100, r / t.total * 100)}%"></i></div></div><div class="tl-actions"><button class="icon-btn" data-action="t-add" data-tid="${t.id}" aria-label="Eine Minute mehr">${bi('', '+1')}</button><button class="icon-btn" data-action="t-toggle" data-tid="${t.id}" aria-label="${t.paused ? 'Fortsetzen' : 'Pausieren'}">${bi(t.paused ? 'play' : 'pause')}</button><button class="icon-btn danger" data-action="t-cancel" data-tid="${t.id}" aria-label="Timer löschen">${bi('x')}</button></div></div>`;
  }).join('');
}
function updateTimerDisplays() {
  timers.forEach(t => {
    const r = remOf(t);
    const d = document.querySelector(`[data-tdisp="${t.id}"]`); if (d) { d.textContent = fmtDur(r); }
    const b = document.querySelector(`[data-tbar="${t.id}"]`); if (b) { b.style.width = `${Math.min(100, r / t.total * 100)}%`; }
    const a = document.querySelector(`[data-tamb="${t.id}"]`); if (a) { a.textContent = fmtDur(r); }
  });
  const btn = $('#timerBtn');
  const time = $('#timerBtnTime');
  const count = $('#timerBtnCount');
  const lbl = $('#timerBtnLabel');
  if (!timers.length) { btn.classList.remove('running'); time.hidden = true; count.hidden = true; lbl.hidden = false; return; }
  const running = timers.filter(t => !t.paused);
  const pool = running.length ? running : timers;
  let next = pool[0];
  pool.forEach(t => { if (remOf(t) < remOf(next)) { next = t; } });
  setClass(btn, 'running', running.length > 0);
  time.hidden = false;time.textContent = fmtDur(remOf(next));lbl.hidden = true;
  count.hidden = timers.length < 2;count.textContent = timers.length;
}
export function tickTimers() {
  const now = Date.now();
  const fired = [];
  timers.forEach(t => { if (!t.paused && !t.done && t.endAt <= now) { t.done = true; fired.push(t); } });
  if (fired.length) {
    timers = timers.filter(t => !t.done);
    saveTimers(); renderTimerList();
    fired.forEach(fireAlarm);
  }
  updateTimerDisplays();
}
export function openTimerPanel() { $('#timerPanel').hidden = false; $('#timerScrim').hidden = false; renderTimerList(); renderTonePicker(); ensureAudio(); }
export function closeTimerPanel() { $('#timerPanel').hidden = true; $('#timerScrim').hidden = true; }

/* ---------- Alarm ---------- */
export let alarms = [];

let alarmLoop = null;
function fireAlarm(t) {
  if (ambientOn) { exitAmbient(); }
  alarms.push(t); renderAlarm();
  if (!alarmLoop) {
    const start = Date.now();
    beep();
    alarmLoop = setInterval(() => {
      if (Date.now() - start > 3 * 60000) { stopAlarmSound(); return; }
      beep();
    }, 1300);
  }
  if (navigator.vibrate) { navigator.vibrate([500, 200, 500, 200, 800]); }
}
function stopAlarmSound() { clearInterval(alarmLoop); alarmLoop = null; }
function renderAlarm() {
  const a = $('#alarm');
  if (!alarms.length) { a.hidden = true; a.innerHTML = ''; document.title = 'Küche · Wochenplan'; return; }
  a.hidden = false;
  a.innerHTML = `<div class="alarm-card" role="alertdialog" aria-live="assertive"><div class="alarm-bell">${ico('bell')}</div><h2>Zeit ist um!</h2><ul>${alarms.map(t => `<li>${esc(t.label)}</li>`).join('')}</ul><div class="alarm-actions"><button class="btn soft xl" data-action="alarm-snooze">${bi('', '+1 Min.')}</button><button class="btn primary xl" data-action="alarm-dismiss">${bi('check', 'OK')}</button></div></div>`;
  document.title = '⏰ Zeit ist um! – Küche';
}
export function dismissAlarm(snooze) {
  if (snooze) { alarms.forEach(t => { addTimer(1, t.label, true); }); }
  alarms = []; stopAlarmSound(); renderAlarm();
  if (snooze) { toast('Timer um 1 Minute verlängert'); }
}

/* =========================================================
   Display wach halten & Vollbild
   ========================================================= */
export let wakeWanted = !!store.get(LS.wake, !!nativeBridge);

export let wakeLock = null;
let wakeBusy = false;
export function acquireWake(cb) {
  if (!navigator.wakeLock || wakeBusy || wakeLock || document.visibilityState !== 'visible') { if (cb) { cb(!!wakeLock); } return; }
  wakeBusy = true;
  navigator.wakeLock.request('screen').then(lock => {
    wakeLock = lock; wakeBusy = false;
    lock.addEventListener('release', () => { wakeLock = null; updateWakeUI(); });
    updateWakeUI(); if (cb) { cb(true); }
  }, e => {
    console.warn('Wake Lock:', e);
    wakeBusy = false; wakeLock = null; updateWakeUI(); if (cb) { cb(false); }
  });
}
export function toggleWake() {
  if (nativeBridge) {
    wakeWanted = !wakeWanted; store.set(LS.wake, wakeWanted);
    nativePost({ type: 'wake', on: wakeWanted }); updateWakeUI();
    toast(wakeWanted ? 'Display bleibt an ✓' : 'Display darf wieder ausgehen');
    return;
  }
  if (!navigator.wakeLock) {
    toast('Auf diesem Gerät nicht verfügbar. Tipp fürs iPad: Einstellungen → Allgemein → Automatische Sperre → „Nie“.', 7000);
    return;
  }
  wakeWanted = !wakeWanted; store.set(LS.wake, wakeWanted);
  if (wakeWanted) {
    acquireWake(ok => {
      if (ok) { toast('Display bleibt an ✓'); }
      else { wakeWanted = false; store.set(LS.wake, false); toast('Display wach halten ist fehlgeschlagen.'); }
      updateWakeUI();
    });
  } else {
    if (wakeLock) { try { wakeLock.release(); } catch (e) { /* egal */ } }
    wakeLock = null; toast('Display darf wieder ausgehen');
  }
  updateWakeUI();
}
export function updateWakeUI() {
  const bs = $$('#wakeSeg button');
  for (let i = 0; i < bs.length; i++) { setClass(bs[i], 'active', (bs[i].getAttribute('data-on') === '1') === wakeWanted); }
  $('#wakeNote').textContent = nativeBridge ? (wakeWanted ? 'An – der Bildschirm geht nicht aus, solange die App offen ist.' : 'Aus – der Bildschirm geht nach der Zeit des Geräts aus.') : !navigator.wakeLock
    ? 'Auf diesem Gerät nicht verfügbar. Tipp fürs iPad: Einstellungen → Allgemein → Automatische Sperre → „Nie“.'
    : wakeWanted ? (wakeLock ? 'An – der Bildschirm geht nicht aus, solange die App offen ist.' : 'An – wird wieder aktiv, sobald die App im Vordergrund ist.') : 'Aus – der Bildschirm geht nach der Zeit des Geräts aus.';
}
const docEl = document.documentElement;
export const fsRequest = docEl.requestFullscreen || docEl.webkitRequestFullscreen || null;
function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
export function toggleFullscreen() {
  if (!fsElement()) {
    try {
      const p = fsRequest.call(docEl);
      if (p && p.then) { p.then(null, () => { toast('Vollbild ist hier nicht möglich.'); }); }
    } catch (e) { toast('Vollbild ist hier nicht möglich.'); }
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) { exit.call(document); }
  }
}
export function updateFsUI() { const s = $('#fsIcon'); if (s) { s.innerHTML = ico(fsElement() ? 'shrink' : 'expand'); } }

/* =========================================================
   Service Worker (Offline-Start)
   ========================================================= */
const swSupported = !!navigator.serviceWorker;
const swAllowed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
export function swStatusText() {
  if (!swSupported) { return 'von diesem Browser nicht unterstützt – der gespeicherte Plan wird genutzt, solange die Seite geöffnet ist'; }
  if (!swAllowed) { return 'nur über HTTPS (z. B. GitHub Pages) möglich'; }
  return navigator.serviceWorker.controller ? 'aktiv – die App startet auch ohne WLAN' : 'wird eingerichtet …';
}
// Start geglückt: dem Service Worker melden, damit er diese Fassung als „letzte gute“ aufhebt
export function bootOk() {
  const b = window.__kuecheBoot || {};
  b.ok = true;
  if (b.safe) {
    setTimeout(() => { toast('Sicherer Start: Die neueste Version startete nicht, daher läuft die zuletzt funktionierende. Bitte Claude Bescheid geben.', 9000); }, 800);
    return;
  }
  try { sessionStorage.removeItem('kueche.safeTried'); } catch (e) { /* egal */ }
  if (!swSupported || !swAllowed || !navigator.serviceWorker) { return; }
  setTimeout(() => {
    try {
      navigator.serviceWorker.ready.then(reg => { if (reg.active) { reg.active.postMessage({ type: 'boot-ok' }); } });
    } catch (e) { /* egal */ }
  }, 4000);   // erst nach ein paar Sekunden ohne Fehler gilt die Fassung als gut
}
export function registerSW() {
  if (!swSupported || !swAllowed) { return; }
  try {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(null, err => {
      console.warn('Service Worker konnte nicht registriert werden:', err);
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (state.view === 'edit') { renderEdit(); } });
  } catch (e) { /* ignorieren */ }
}

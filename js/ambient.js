/* Küchen-App · ambient.js – Ruhemodus & Weihnachtszeit */
import { $, $$, LS, dishIcon, esc, fmtDayLong, ico, isArray, pad, setClass, store, toast, todayISO, todayIndex } from './util.js';
import { effectiveWeek, state } from './state.js';
import { currentQuote, renderToday } from './views.js';
import { alarms, closeTimerPanel, fmtDur, remOf, timers } from './timers.js';
import { evTimeText, eventsOn } from './calendar.js';
import { weatherInfo, weatherLoc } from './weather.js';
import { closeSyncSettings } from './sync.js';

/* =========================================================
   Ambient-Ruhemodus (automatisch nach X Minuten ohne Berührung oder per Knopf)
   ========================================================= */
let lastActivity = Date.now();

export var ambientOn = false;
export let ambientMinute = -1;
function ambientAutoMin() {
  const c = store.get(LS.ambient, null);
  return c && typeof c.auto === 'number' ? c.auto : 2;
}
export function setAmbientAuto(min) {
  store.set(LS.ambient, { auto: min });
  markActivity();
  renderAmbientSettings();
  toast(min ? `Ruhemodus startet nach ${min} Minuten ohne Berührung.` : 'Ruhemodus startet nicht mehr automatisch.');
}
export function renderAmbientSettings() {
  const m = ambientAutoMin();
  const bs = $$('#ambSeg button');
  for (let i = 0; i < bs.length; i++) { setClass(bs[i], 'active', +bs[i].getAttribute('data-min') === m); }
  $('#ambNote').textContent = m ? `Startet nach ${m} Minuten ohne Berührung.` : 'Aus – der Bildschirm bleibt bei der App, bis du den Ruhemodus selbst startest.';
}
export function startAmbientNow() {
  if (alarms.length) { toast('Erst den Timer-Alarm beenden.'); return; }
  if (!$('#syncModal').hidden) { closeSyncSettings(); }
  enterAmbient();
}
export function markActivity() { lastActivity = Date.now(); }
function canEnterAmbient() {
  if (ambientOn || state.cookId || alarms.length) { return false; }
  if (!$('#modal').hidden || !$('#evModal').hidden || !$('#shopModal').hidden || !$('#syncModal').hidden || !$('#pickModal').hidden || !$('#schedModal').hidden) { return false; }
  const a = document.activeElement;
  if (a && a !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { return false; }
  return true;
}
export function checkIdle() {
  const m = ambientAutoMin();
  if (m && Date.now() - lastActivity >= m * 60 * 1000 && canEnterAmbient()) { enterAmbient(); }
}
function setThemeColor(c) { const m = document.querySelector('meta[name="theme-color"]'); if (m) { m.setAttribute('content', c); } }
function enterAmbient() {
  closeTimerPanel();
  updateAmbientPhoto();
  setThemeColor(ambientPhoto() ? '#9EA0AE' : '#2E2621');
  ambientOn = true;
  renderAmbient();
  $('#ambient').hidden = false;
}
export function exitAmbient() {
  if (!ambientOn) { return; }
  ambientOn = false;
  setThemeColor(document.documentElement.classList.contains('theme-dark') ? '#1B1714' : '#FAF8F5');
  $('#ambient').hidden = true; $('#ambContent').innerHTML = '';
  markActivity();
  if (state.dayIndex !== todayIndex() || state.weekOffset) { state.dayIndex = todayIndex(); state.weekOffset = 0; renderToday(); }
}
function ambMeal(slot, id) {
  const r = id && state.recipes[id];
  return `<div class="amb-meal ${slot}"><span class="mh-dish">${ico(r ? dishIcon(r.title) : 'pot')}</span><div><small>${slot === 'lunch' ? 'Mittag' : 'Abend'}</small><span>${r ? esc(r.title) : '– nichts geplant –'}</span></div></div>`;
}
export function renderAmbient() {
  const now = new Date();
  const w = state.weather;
  const evs = eventsOn(todayISO());
  const ti = todayIndex();
  let html = `<div class="amb-wrap"><div class="amb-left"><div><div class="amb-time" id="ambTime">${pad(now.getHours())}:${pad(now.getMinutes())}</div><div class="amb-date">${fmtDayLong(now)}</div>`;
  if (w) {
    const info = weatherInfo(w.code, w.day);
    html += `<div class="amb-weather">${ico(info[0])}${w.temp} °C${info[1] ? ` · ${info[1]}` : ''}${weatherLoc() && weatherLoc().name ? ` · ${esc(weatherLoc().name)}` : ''}</div>`;
  }
  const xm = xmasInfo();
  if (xm.on) { html += `<div class="amb-advent">${wreathSVG(xm.lit)}<div><b>${esc(xm.label)}</b><small>${esc(xm.sub)}</small></div></div>`; }
  html += `</div><div class="amb-quote"><small>Gedanke des Tages</small>${esc(currentQuote())}</div></div><div class="amb-right">`;
  if (state.plan) {
    const week = effectiveWeek();
    html += `<div class="amb-sec"><h3>Heute auf dem Tisch</h3>${ambMeal('lunch', week[ti].lunch)}${ambMeal('dinner', week[ti].dinner)}</div>`;
  }
  html += `<div class="amb-sec"><h3>Termine heute</h3>${evs.length
  ? evs.slice(0, 5).map(e => `<div class="amb-ev${e.done ? ' done' : ''}"><b>${e.time ? esc(evTimeText(e)) : '•'}</b>${esc(e.title)}</div>`).join('') +
    (evs.length > 5 ? `<div class="amb-muted">+${evs.length - 5} weitere</div>` : '')
  : '<div class="amb-muted">Keine Termine – genieß den Tag.</div>'}</div>`;
  if (timers.length) {
    html += `<div class="amb-sec"><h3>Timer</h3>${timers.map(t => `<div class="amb-timer">${esc(t.label)}: <span data-tamb="${t.id}">${fmtDur(remOf(t))}</span>${t.paused ? ' (pausiert)' : ''}</div>`).join('')}</div>`;
  }
  html += '</div></div><div class="amb-hint">Tippe irgendwo, um zurückzukehren</div>';
  $('#ambContent').innerHTML = html;
  ambientMinute = now.getMinutes();
  // Nachtmodus: abends und nachts gedimmt, damit das Küchen-Display nicht blendet
  setClass($('#ambient'), 'night', now.getHours() >= 21 || now.getHours() < 6);
}

/* =========================================================
   Weihnachtszeit (1. Advent – 6. Januar): Schnee, Adventskranz
   ========================================================= */
function adventSundays(y) {
  const d24 = new Date(y, 11, 24);
  const fourth = new Date(y, 11, 24 - d24.getDay());
  const out = [];
  for (let k = 3; k >= 0; k--) { out.push(new Date(fourth.getFullYear(), fourth.getMonth(), fourth.getDate() - 7 * k)); }
  return out;
}
export function xmasInfo(now) {
  now = now || new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const dd = now.getDate();
  const t = new Date(y, m, dd);
  if (m === 0 && dd <= 6) { return { on: true, lit: 4, label: 'Frohes neues Jahr!', sub: 'Schöne Zeit bis Dreikönig' }; }
  const adv = adventSundays(y);
  if (t < adv[0]) { return { on: false }; }
  let lit = 0;
  adv.forEach(s => { if (t >= s) { lit++; } });
  const days = Math.round((new Date(y, 11, 24) - t) / 86400000);
  if (days > 0) { return { on: true, lit, label: `${lit}. Advent`, sub: days === 1 ? 'Morgen ist Heiligabend!' : `Noch ${days} Tage bis Heiligabend` }; }
  if (dd <= 26) { return { on: true, lit: 4, label: 'Frohe Weihnachten!', sub: dd === 24 ? 'Heiligabend' : `${dd - 24}. Weihnachtsfeiertag` }; }
  return { on: true, lit: 4, label: 'Schöne Feiertage', sub: 'Bald beginnt das neue Jahr' };
}
export function wreathSVG(lit) {
  let s = '<svg class="wreath" viewBox="0 0 200 122" aria-hidden="true">';
  s += '<ellipse cx="100" cy="96" rx="82" ry="19" fill="none" stroke="#2B5634" stroke-width="17"/>';
  s += '<ellipse cx="100" cy="96" rx="82" ry="19" fill="none" stroke="#3F7B4C" stroke-width="8" stroke-dasharray="2 6" stroke-linecap="round"/>';
  s += '<ellipse cx="100" cy="93" rx="80" ry="17" fill="none" stroke="#5C9A68" stroke-width="2" stroke-dasharray="1 9" stroke-linecap="round"/>';
  [[28, 90], [58, 112], [100, 115], [142, 112], [172, 90], [76, 79], [124, 79]].forEach(b => {
    s += `<circle cx="${b[0]}" cy="${b[1]}" r="3.6" fill="#C0392B"/><circle cx="${b[0] - 1}" cy="${b[1] - 1.2}" r="1" fill="#F5B7B1"/>`;
  });
  // Reihenfolge des Anzündens: hinten links, vorne rechts, hinten rechts, vorne links
  const candles = [[56, 86, 0], [144, 86, 2], [82, 101, 3], [118, 101, 1]];
  candles.forEach(c => {
    const x = c[0];
    const base = c[1];
    const top = base - 42;
    const on = c[2] < lit;
    if (on) {
      s += `<circle cx="${x}" cy="${top - 9}" r="11" fill="#F6C453" opacity=".22"/>`;
      s += `<path class="flame" d="M${x} ${top - 17}C${x + 6} ${top - 9} ${x + 5} ${top - 2} ${x} ${top - 1}C${x - 5} ${top - 2} ${x - 6} ${top - 9} ${x} ${top - 17}Z" fill="#F6C453"/>`;
    }
    s += `<line x1="${x}" y1="${top}" x2="${x}" y2="${top - 4}" stroke="#3B2F28" stroke-width="1.6"/>`;
    s += `<rect x="${x - 7}" y="${top}" width="14" height="42" rx="3" fill="#B8322F"/>`;
    s += `<rect x="${x - 5}" y="${top + 3}" width="3" height="34" rx="1.5" fill="#D9584F" opacity=".8"/>`;
  });
  return `${s}</svg>`;
}
function snowHTML(n, big) {
  let h = '';
  for (let i = 0; i < n; i++) {
    const size = big ? 3 + Math.random() * 6 : 2.5 + Math.random() * 4;
    const dur = (big ? 9 : 14) + Math.random() * 10;
    const delay = -Math.random() * dur;
    const left = Math.random() * 100;
    const op = big ? 0.45 + Math.random() * 0.5 : 0.35 + Math.random() * 0.45;
    h += `<i class="flake" style="left:${left.toFixed(2)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;opacity:${op.toFixed(2)};-webkit-animation-duration:${dur.toFixed(1)}s;animation-duration:${dur.toFixed(1)}s;-webkit-animation-delay:${delay.toFixed(1)}s;animation-delay:${delay.toFixed(1)}s"></i>`;
  }
  return h;
}
/* Hintergrundbilder für den Ruhemodus (Monate: 0 = Januar … 11 = Dezember) */
// Bilder für den Ruhemodus stehen in plan.json (content.ambientPhotos, Monate 1–12)
function ambientPhotoList() { return (state.plan && state.plan.content.ambientPhotos) || []; }
function ambientPhoto() {
  const m = new Date().getMonth() + 1;
  const list = ambientPhotoList();
  for (let i = 0; i < list.length; i++) { if (isArray(list[i].months) && list[i].months.includes(m) && list[i].src) { return list[i]; } }
  return null;
}
let ambPhotoSrc = null;
export function updateAmbientPhoto() {
  const p = ambientPhoto();
  const el = $('#ambPhoto');
  setClass($('#ambient'), 'has-photo', !!p);
  if (!p) { el.style.backgroundImage = ''; ambPhotoSrc = null; return; }
  if (ambPhotoSrc !== p.src) {
    ambPhotoSrc = p.src;
    el.style.backgroundImage = `url(${p.src})`;
    el.style.backgroundPosition = p.pos || '50% 50%';
    el.style.setProperty('--pos-phone', p.posPhone || '50% 0');
    el.style.setProperty('--size-phone', p.sizePhone || 'auto 112%');
    const img = new Image(); img.src = p.src;   // vorladen, damit der Ruhemodus sofort fertig aussieht
  }
}
let xmasOn = null;
export function updateSeason() {
  const x = xmasInfo();
  const on = !!x.on;
  if (on === xmasOn) { return; }
  xmasOn = on;
  setClass(document.body, 'xmas', on);
  $('#snowHome').innerHTML = on ? snowHTML(18, false) : '';
  $('#ambSnow').innerHTML = on ? snowHTML(55, true) : '';
}

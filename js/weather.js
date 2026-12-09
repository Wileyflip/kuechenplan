/* Küchen-App · weather.js – Wetter (Open-Meteo) */
import { $, esc, getFamSet, ico, pad } from './util.js';
import { http, state } from './state.js';
import { ambientOn, renderAmbient } from './ambient.js';

/* =========================================================
   Wetter (Open-Meteo, Ort aus plan.json oder Einstellungen) – offline einfach ausgeblendet
   ========================================================= */
// Ort: Familien-Einstellung, sonst plan.json (content.weather)
export function weatherLoc() {
  const w = getFamSet().weather || (state.plan && state.plan.content.weather) || null;
  return w && typeof w.lat === 'number' && typeof w.lon === 'number' ? w : null;
}
export var weatherFor = '';
export function weatherInfo(code, isDay) {
  if (code === 0) { return isDay ? ['sun', 'Klar', ''] : ['moon', 'Klar', 'cool']; }
  if (code === 1 || code === 2) { return isDay ? ['cloudSun', 'Leicht bewölkt', ''] : ['cloud', 'Leicht bewölkt', 'cool']; }
  if (code === 3) { return ['cloud', 'Bewölkt', 'cool']; }
  if (code === 45 || code === 48) { return ['fog', 'Nebel', 'cool']; }
  if (code >= 51 && code <= 57) { return ['rain', 'Nieselregen', 'cool']; }
  if (code >= 61 && code <= 67) { return ['rain', 'Regen', 'cool']; }
  if (code >= 71 && code <= 77) { return ['snow', 'Schnee', 'cool']; }
  if (code >= 80 && code <= 82) { return ['rain', 'Regenschauer', 'cool']; }
  if (code === 85 || code === 86) { return ['snow', 'Schneeschauer', 'cool']; }
  if (code >= 95) { return ['storm', 'Gewitter', 'cool']; }
  return ['cloud', '', 'cool'];
}
export async function loadWeather() {
  const loc = weatherLoc();
  if (!loc) { state.weather = null; renderWeather(); return; }
  weatherFor = `${loc.lat},${loc.lon}`;
  const res = await http(`https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current_weather=true`);
  try {
    if (res.status !== 200) { throw new Error(`HTTP ${res.status}`); }
    const cw = JSON.parse(res.text).current_weather;
    if (!cw || typeof cw.temperature !== 'number') { throw new Error('keine Daten'); }
    state.weather = { temp: Math.round(cw.temperature), code: +cw.weathercode, day: cw.is_day !== 0, at: Date.now() };
  } catch (e) { state.weather = null; }
  renderWeather();
}
// iPhone: Wetter als Karte unten auf der Startseite (statt oben in der Leiste)
export function weatherCardInner() {
  const w = state.weather;
  if (!w) { return ''; }
  const info = weatherInfo(w.code, w.day);
  const place = (weatherLoc() || {}).name || '';
  return `<span class="wxc-ic">${ico(info[0], info[2])}</span><span class="wxc-main"><b>${w.temp}°</b> ${esc(info[1] || '')}<small>${esc(place)}</small></span><span class="wxc-more">Vorhersage ›</span>`;
}
function renderWeather() {
  const card = $('#wxCard');
  if (card) { const inner = weatherCardInner(); card.innerHTML = inner; card.hidden = !inner; }
  const w = state.weather;
  const box = $('#weather');
  if (!w) { box.hidden = true; }
  else {
    const info = weatherInfo(w.code, w.day);
    $('#weatherIcon').innerHTML = ico(info[0], info[2]);
    $('#weatherTemp').textContent = `${w.temp}°`;
    const place = (weatherLoc() || {}).name || '';
    $('#weatherDesc').textContent = info[1] || place;
    box.title = `${(place ? `${place}: ` : '') + (info[1] ? `${info[1]}, ` : '') + w.temp} °C`;
    box.hidden = false;
  }
  if (ambientOn) { renderAmbient(); }
}

/* ---------- Vorhersage (Fenster beim Antippen des Wetters) ---------- */
let forecast = null;   // { at, key, data }
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const hhmm = (iso) => iso.slice(11, 16);

async function loadForecast(loc) {
  const key = `${loc.lat},${loc.lon}`;
  if (forecast && forecast.key === key && Date.now() - forecast.at < 30 * 60000) { return forecast.data; }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&timezone=Europe%2FBerlin&forecast_days=4` +
    '&hourly=temperature_2m,precipitation_probability,weathercode,is_day' +
    '&daily=weathercode,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max';
  const res = await http(url);
  if (res.status !== 200) { throw new Error('offline'); }
  const data = JSON.parse(res.text);
  if (!data.hourly || !data.daily) { throw new Error('keine Vorhersage'); }
  forecast = { at: Date.now(), key, data };
  return data;
}

export async function openWeather() {
  const loc = weatherLoc();
  $('#wxHead').textContent = loc && loc.name ? `Wetter in ${loc.name}` : 'Wetter';
  $('#wxBody').innerHTML = '<p class="muted">Lade Vorhersage …</p>';
  $('#wxModal').hidden = false;
  if (!loc) { $('#wxBody').innerHTML = '<p class="muted">Kein Ort eingestellt – in den Einstellungen unter „Familie“ wählen.</p>'; return; }
  try { renderForecast(await loadForecast(loc)); }
  catch (e) { $('#wxBody').innerHTML = '<p class="muted">Die Vorhersage ist gerade nicht erreichbar. Bitte später nochmal versuchen.</p>'; }
}
export function closeWeather() { $('#wxModal').hidden = true; }

function renderForecast(d) {
  const h = d.hourly, now = new Date();
  const nowKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:00`;
  let i0 = h.time.indexOf(nowKey); if (i0 < 0) { i0 = 0; }
  const hours = [];
  for (let i = i0; i < Math.min(h.time.length, i0 + 12); i++) { hours.push(i); }
  // Regen in den nächsten 12 Stunden?
  const wet = hours.find((i) => (h.precipitation_probability[i] || 0) >= 50);
  const snowy = (c) => (c >= 71 && c <= 77) || c === 85 || c === 86;
  let note;
  if (wet == null) { note = 'In den nächsten Stunden bleibt es voraussichtlich trocken.'; }
  else {
    const what = snowy(h.weathercode[wet]) ? 'Schnee' : 'Regen';
    note = wet === i0 ? `Gerade ${what} (${h.precipitation_probability[wet]} %).` : `${what} wahrscheinlich ab ${hhmm(h.time[wet])} Uhr (${h.precipitation_probability[wet]} %).`;
  }
  const dd = d.daily;
  let html = `<p class="wx-note">${ico(wet == null ? 'sun' : 'rain')}<span>${esc(note)}</span></p>`;
  html += '<div class="wx-hours">' + hours.map((i) => {
    const info = weatherInfo(h.weathercode[i], h.is_day[i] !== 0);
    const p = h.precipitation_probability[i] || 0;
    return `<div class="wx-h${i === i0 ? ' now' : ''}"><small>${i === i0 ? 'Jetzt' : hhmm(h.time[i])}</small>${ico(info[0])}<b>${Math.round(h.temperature_2m[i])}°</b><span class="wx-p${p >= 50 ? ' wet' : ''}">${p} %</span></div>`;
  }).join('') + '</div>';
  html += `<div class="wx-today"><div><small>Heute</small><b>${Math.round(dd.temperature_2m_max[0])}° / ${Math.round(dd.temperature_2m_min[0])}°</b></div>` +
    `<div><small>Sonnenaufgang</small><b>${hhmm(dd.sunrise[0])}</b></div><div><small>Sonnenuntergang</small><b>${hhmm(dd.sunset[0])}</b></div></div>`;
  html += '<div class="wx-days">' + [1, 2, 3].filter((k) => dd.time[k]).map((k) => {
    const dt = new Date(`${dd.time[k]}T12:00`), info = weatherInfo(dd.weathercode[k], true);
    return `<div class="wx-day"><b>${k === 1 ? 'Morgen' : WD[dt.getDay()]}</b>${ico(info[0])}<span class="wx-desc">${esc(info[1])}</span>` +
      `<span class="wx-p${(dd.precipitation_probability_max[k] || 0) >= 50 ? ' wet' : ''}">${dd.precipitation_probability_max[k] || 0} %</span>` +
      `<span class="wx-t">${Math.round(dd.temperature_2m_max[k])}° / ${Math.round(dd.temperature_2m_min[k])}°</span></div>`;
  }).join('') + '</div><p class="muted wx-src">Daten: Open-Meteo · Regen = Wahrscheinlichkeit</p>';
  $('#wxBody').innerHTML = html;
}

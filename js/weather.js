/* Küchen-App · weather.js – Wetter (Open-Meteo) */
import { $, getFamSet, ico } from './util.js';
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
function renderWeather() {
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

/* Küchen-App · calendar.js – Kalender & Termin-Editor */
import { $, LS, getFamSet, MONTHS, MONTHS_SHORT, addDaysISO, esc, fmtDayLong, fmtShort, ico, isArray, isoDate, isoWeek, mondayOf, pad, parseISO, store, toast, todayISO, uid } from './util.js';
import { state } from './state.js';
import { bi, currentQuote, renderToday } from './views.js';
import { trashPut } from './planner.js';
import { closeTimerPanel } from './timers.js';
import { ambientOn, renderAmbient, wreathSVG, xmasInfo } from './ambient.js';

/* =========================================================
   Kalender – Termine liegen nur im localStorage (nie in plan.json)
   ========================================================= */
export const EV_COLORS = [
  { key: '',      label: 'Keine Farbe', cls: 'sw-none' },
  { key: 'sage',  label: 'Salbeigrün',  cls: 'sw-sage' },
  { key: 'terra', label: 'Terrakotta',  cls: 'sw-terra' },
  { key: 'gold',  label: 'Gold',        cls: 'sw-gold' },
  { key: 'blue',  label: 'Taubenblau',  cls: 'sw-blue' }
];
const MONTH_WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const evEdit = { id: null, color: '', delArmed: false, delTimer: null };

export function getEvents() {
  const e = store.get(LS.events, []);
  return isArray(e) ? e.filter(x => x && x.id && x.date) : [];
}
export function saveEvents(list) { store.set(LS.events, list); }
function findEvent(id) { const l = getEvents(); for (let i = 0; i < l.length; i++) { if (l[i].id === id) { return l[i]; } } return null; }
export function evCompare(a, b) {
  if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
  const ta = a.time || '';
  const tb = b.time || '';
  if (ta !== tb) { if (!ta) { return -1; } if (!tb) { return 1; } return ta < tb ? -1 : 1; }
  return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
}
export function eventsOn(iso) { return getEvents().filter(e => e.date === iso).sort(evCompare); }
function colorCls(c) { return c ? ` c-${c}` : ''; }
/* „10:00–11:30“ bzw. „10:00“ (nur Beginn) bzw. '' (ganztägig) */
export function evTimeText(e) { return e.time ? (e.endTime ? `${e.time}–${e.endTime}` : e.time) : ''; }
function dayLabel(iso) {
  const t = todayISO();
  const rel = iso === t ? 'Heute' : iso === addDaysISO(t, 1) ? 'Morgen' : iso === addDaysISO(t, -1) ? 'Gestern' : '';
  const txt = fmtDayLong(parseISO(iso));
  return rel ? `${rel} · ${txt}` : txt;
}

function evRowHTML(e) {
  return `<div class="ev-row${e.done ? ' done' : ''}"><button class="ev-check" data-action="ev-toggle" data-id="${esc(e.id)}" aria-pressed="${!!e.done}" aria-label="${e.done ? 'Wieder öffnen' : 'Abhaken'}"><span class="bi"><span class="box">${ico('check')}</span></span></button><button class="ev-open${colorCls(e.color)}" data-action="ev-edit" data-id="${esc(e.id)}">${e.time ? `<span class="ev-time">${esc(evTimeText(e))}</span>` : '<span class="ev-time allday">ganztägig</span>'}<span class="ev-title">${esc(e.title)}</span></button></div>`;
}
export function todayEventsHTML() {
  const t = todayISO();
  const evs = eventsOn(t);
  return `<div class="card today-events"><div class="box-head"><h2>${ico('calendarDays')}Heutige Termine</h2><button class="btn soft small" data-action="ev-new" data-date="${t}">${bi('plus', 'Termin')}</button></div>${evs.length ? evs.map(evRowHTML).join('') : '<p class="ev-empty">Heute stehen keine Termine an.</p>'}</div>`;
}
export function quoteCardHTML() {
  const x = xmasInfo();
  const main = `<div class="q-label">Gedanke des Tages</div><div class="q-text">${esc(currentQuote())}</div><div class="q-nav"><button class="icon-btn" data-action="quote-prev" aria-label="Vorheriges Zitat">${bi('chevL')}</button><button class="icon-btn" data-action="quote-next" aria-label="Nächstes Zitat">${bi('chevR')}</button></div>`;
  if (!x.on) { return `<div class="quote-card">${main}</div>`; }
  return `<div class="quote-card xmas"><div class="q-main">${main}</div><div class="q-wreath">${wreathSVG(x.lit)}<b>${esc(x.label)}</b><small>${esc(x.sub)}</small></div></div>`;
}
function agendaHTML(list, emptyText) {
  if (!list.length) { return `<p class="ev-empty">${emptyText}</p>`; }
  let html = '';
  let curDate = null;
  const t = todayISO();
  list.forEach(e => {
    if (e.date !== curDate) {
      if (curDate !== null) { html += '</div>'; }
      curDate = e.date;
      html += `<div class="ag-day"><div class="ag-date${e.date === t ? ' today' : ''}">${esc(dayLabel(e.date))}</div>`;
    }
    html += evRowHTML(e);
  });
  return `${html}</div>`;
}
function chipEvHTML(e) {
  return `<button class="chip-ev${colorCls(e.color)}${e.done ? ' done' : ''}" data-action="ev-edit" data-id="${esc(e.id)}">${e.time ? `<b>${esc(evTimeText(e))}</b>` : ''}${esc(e.title)}</button>`;
}
export function weekRangeShort(mon) {
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  return `${mon.getDate()}.${mon.getMonth() === sun.getMonth() ? '' : `${mon.getMonth() + 1}.`}–${sun.getDate()}.${sun.getMonth() + 1}.`;
}

export function weekRangeText(mon, withYear = true) {
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const year = withYear ? ` ${sun.getFullYear()}` : '';
  if (mon.getMonth() === sun.getMonth()) { return `${mon.getDate()}.–${sun.getDate()}. ${MONTHS[sun.getMonth()]}${year}`; }
  if (mon.getFullYear() === sun.getFullYear()) { return `${mon.getDate()}. ${MONTHS_SHORT[mon.getMonth()]} – ${sun.getDate()}. ${MONTHS_SHORT[sun.getMonth()]}${year}`; }
  return `${mon.getDate()}. ${MONTHS_SHORT[mon.getMonth()]} ${mon.getFullYear()} – ${sun.getDate()}. ${MONTHS_SHORT[sun.getMonth()]} ${sun.getFullYear()}`;
}

export function renderCal() {
  const el = $('#view-cal');
  const c = state.cal;
  const today = todayISO();
  const anchor = parseISO(c.anchor);
  let title;
  let sub;
  let body = '';
  let newDate;
  if (c.mode === 'week') {
    const mon = mondayOf(anchor);
    const monIso = isoDate(mon);
    const sunIso = addDaysISO(monIso, 6);
    const weekEvents = getEvents().filter(e => e.date >= monIso && e.date <= sunIso).length;
    title = `KW ${isoWeek(mon)}`;
    sub = `${weekRangeText(mon)} · ${weekEvents ? `${weekEvents} Termin${weekEvents > 1 ? 'e' : ''}` : 'keine Termine'}`;
    newDate = (today >= monIso && today <= sunIso) ? today : monIso;
    body = '<div class="cal-week">';
    for (let i = 0; i < 7; i++) {
      const iso = addDaysISO(monIso, i);
      const evs = eventsOn(iso);
      body += `<div class="cal-day${iso === today ? ' is-today' : ''}${iso < today ? ' is-past' : ''}">
        <div class="cd-head"><span class="cd-name">${MONTH_WD[i]}</span><span class="cd-date">${fmtShort(iso)}</span>${iso === today ? '<span class="cd-today">Heute</span>' : ''}</div>
        <div class="cd-list">${evs.map(chipEvHTML).join('')}</div>
        <button class="cd-add" data-action="ev-new" data-date="${iso}" aria-label="Termin am ${fmtShort(iso)} hinzufügen">${bi('plus')}</button></div>`;
    }
    body += '</div>';
    const upcoming = getEvents().filter(e => e.date >= today).sort(evCompare).slice(0, 40);
    body += `<div class="card agenda"><h3>Kommende Termine</h3>${agendaHTML(upcoming, 'Keine kommenden Termine. Tippe auf „+ Termin“, um etwas einzutragen.')}</div>`;
  } else {
    const y = anchor.getFullYear();
    const m = anchor.getMonth();
    const first = new Date(y, m, 1);
    const last = new Date(y, m + 1, 0);
    const start = mondayOf(first);
    const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const monthPrefix = `${y}-${pad(m + 1)}-`;
    const monthEvents = getEvents().filter(e => e.date.indexOf(monthPrefix) === 0).length;
    title = `${MONTHS[m]} ${y}`;
    sub = monthEvents ? `${monthEvents} Termin${monthEvents > 1 ? 'e' : ''} in diesem Monat` : 'keine Termine in diesem Monat';
    newDate = c.selected;
    body = `<div class="cal-month"><div class="cm-row">${MONTH_WD.map(w => `<div class="cm-wd">${w}</div>`).join('')}</div>`;
    while (cursor <= last || cursor.getDay() !== 1) {
      if (cursor.getDay() === 1) { body += '<div class="cm-row">'; }
      const ciso = isoDate(cursor);
      const cevs = eventsOn(ciso);
      const out = cursor.getMonth() !== m;
      const count = `${cevs.length} Termin${cevs.length === 1 ? '' : 'e'}`;
      body += `<button class="cm-cell${out ? ' out' : ''}${ciso === today ? ' today' : ''}${ciso === c.selected ? ' sel' : ''}" data-action="cal-select" data-date="${ciso}" aria-label="${esc(dayLabel(ciso))}, ${count}" aria-pressed="${ciso === c.selected}"><span class="cm-num">${cursor.getDate()}</span>${cevs.slice(0, 3).map(e => `<span class="cm-ev${e.done ? ' done' : ''}"><span class="dot${colorCls(e.color)}"></span>${e.time ? `${esc(evTimeText(e))} ` : ''}${esc(e.title)}</span>`).join('')}${cevs.length > 3 ? `<span class="cm-more">+${cevs.length - 3} weitere</span>` : ''}</button>`;
      cursor.setDate(cursor.getDate() + 1);
      if (cursor.getDay() === 1) { body += '</div>'; }
    }
    body += '</div>';
    const sevs = eventsOn(c.selected);
    body += `<div class="card agenda"><div class="box-head"><h2>${esc(dayLabel(c.selected))}</h2><button class="btn terra small" data-action="ev-new" data-date="${c.selected}">${bi('plus', 'Termin')}</button></div>${sevs.length ? sevs.map(evRowHTML).join('') : '<p class="ev-empty">Keine Termine an diesem Tag.</p>'}</div>`;
  }
  el.innerHTML =
    `<div class="card cal-head"><button class="btn terra xl cal-new" data-action="ev-new" data-date="${newDate}" aria-label="Neuer Termin" title="Neuer Termin">${bi('plus', 'Termin')}</button><div class="cal-title"><h2>${esc(title)}</h2><p class="muted">${esc(sub)}</p>${peopleLegend()}</div><div class="cal-nav"><button class="icon-btn" data-action="cal-prev" aria-label="Zurück">${bi('chevL')}</button><button class="btn soft" data-action="cal-today">${bi('', 'Heute')}</button><button class="icon-btn" data-action="cal-next" aria-label="Weiter">${bi('chevR')}</button></div><div class="seg" role="group" aria-label="Ansicht"><button data-action="cal-mode" data-mode="week" class="${c.mode === 'week' ? 'active' : ''}">Woche</button><button data-action="cal-mode" data-mode="month" class="${c.mode === 'month' ? 'active' : ''}">Monat</button></div></div>${body}`;
}
export function calShift(dir) {
  const c = state.cal;
  const a = parseISO(c.anchor);
  if (c.mode === 'week') { c.anchor = addDaysISO(c.anchor, 7 * dir); }
  else {
    const nm = new Date(a.getFullYear(), a.getMonth() + dir, 1);
    c.anchor = isoDate(nm);
    const t = todayISO();
    c.selected = (t.slice(0, 7) === c.anchor.slice(0, 7)) ? t : c.anchor;
  }
  renderCal();
}
export function calToday() { state.cal.anchor = todayISO(); state.cal.selected = todayISO(); renderCal(); }
export function calMode(mode) {
  const c = state.cal;
  c.mode = mode === 'month' ? 'month' : 'week';
  store.set(LS.calMode, c.mode);
  if (c.mode === 'month') {
    const t = todayISO();
    c.selected = (t.slice(0, 7) === c.anchor.slice(0, 7)) ? t : (c.selected.slice(0, 7) === c.anchor.slice(0, 7) ? c.selected : c.anchor);
  }
  renderCal();
}
export function calSelect(iso) {
  const c = state.cal;
  c.selected = iso;
  if (iso.slice(0, 7) !== c.anchor.slice(0, 7)) { c.anchor = iso; }
  renderCal();
}
export function renderEventsEverywhere() { renderToday(); renderCal(); if (ambientOn) { renderAmbient(); } }

/* ---------- Termin-Editor ---------- */
// Farbe → Person (aus plan.json content.calendarPeople), sonst der Farbname
// Namen liegen in den Familien-Einstellungen (Geräte-Sync) – bewusst nicht in plan.json, das Repository ist öffentlich
function people() { return getFamSet().calendarPeople || (state.plan && state.plan.content.calendarPeople) || {}; }
function colorName(c) { return people()[c.key] || c.label; }
function peopleLegend() {
  const p = people();
  const items = EV_COLORS.filter(c => c.key && p[c.key]);
  return items.length ? `<div class="cal-legend">${items.map(c => `<span><i class="sw-dot ${c.cls}"></i>${esc(p[c.key])}</span>`).join('')}</div>` : '';
}
export function renderSwatches() {
  $('#evSwatches').innerHTML = EV_COLORS.map(c => {
    const on = evEdit.color === c.key, name = c.key ? colorName(c) : 'Keine';
    return `<div class="sw-item"><button class="swatch ${c.cls}${on ? ' on' : ''}" data-action="ev-color" data-color="${c.key}" aria-pressed="${on}" aria-label="${esc(name)}" title="${esc(name)}">${on ? bi('check') : ''}</button><small>${esc(name)}</small></div>`;
  }).join('');
}
function disarmDelete() {
  evEdit.delArmed = false; clearTimeout(evEdit.delTimer);
  const b = $('#evDeleteBtn'); b.className = 'btn danger'; b.innerHTML = bi('trash', 'Löschen');
}
export function openEventEditor(id, dateIso) {
  const e = id ? findEvent(id) : null;
  if (id && !e) { toast('Termin nicht gefunden'); return; }
  closeTimerPanel();
  evEdit.id = e ? e.id : null;
  evEdit.color = e ? (e.color || '') : '';
  disarmDelete();
  $('#evHead').textContent = e ? 'Termin bearbeiten' : 'Neuer Termin';
  $('#evTitle').value = e ? e.title : '';
  $('#evDate').value = e ? e.date : (dateIso || todayISO());
  $('#evTime').value = e ? (e.time || '') : '';
  $('#evEnd').value = e ? (e.endTime || '') : '';
  $('#evEditActions').style.display = e ? '' : 'none';
  $('#evDoneBtn').innerHTML = bi('check', e && e.done ? 'Wieder offen' : 'Erledigt');
  renderSwatches();
  $('#evModal').hidden = false;
  if (!e) { try { $('#evTitle').focus(); } catch (err) { /* egal */ } }
}
export function closeEventEditor() {
  $('#evModal').hidden = true;
  disarmDelete();
  try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ }
}
function parseDateInput(v) {
  v = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { return v; }
  const m = v.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);   // Fallback: 12.12.2026
  if (m) { let y = +m[3]; if (y < 100) { y += 2000; } return `${y}-${pad(+m[2])}-${pad(+m[1])}`; }
  return '';
}
function parseTimeInput(v) {
  const m = String(v || '').match(/^(\d{1,2})[:.](\d{2})/);
  if (!m || +m[1] > 23 || +m[2] > 59) { return ''; }
  return `${pad(+m[1])}:${m[2]}`;
}
export function saveEventFromEditor() {
  const title = $('#evTitle').value.trim();
  const date = parseDateInput($('#evDate').value);
  const time = parseTimeInput($('#evTime').value);
  const endTime = parseTimeInput($('#evEnd').value);
  if (!title) { toast('Bitte einen Titel eingeben.'); try { $('#evTitle').focus(); } catch (e) { /* egal */ } return; }
  if (!date) { toast('Bitte ein gültiges Datum wählen.'); return; }
  if (endTime && !time) { toast('Bitte auch eintragen, ab wann der Termin beginnt („von“).'); return; }
  if (endTime && endTime <= time) { toast('Das Ende („bis“) muss nach dem Beginn liegen.'); return; }
  const list = getEvents();
  const wasEdit = !!evEdit.id;
  const color = evEdit.color;
  if (wasEdit) {
    list.forEach(e => { if (e.id === evEdit.id) { e.title = title; e.date = date; e.time = time; e.endTime = endTime; e.color = color; } });
  } else {
    list.push({ id: uid(), title, date, time, endTime, color, done: false, created: Date.now() });
  }
  saveEvents(list);
  closeEventEditor();
  state.cal.anchor = date;state.cal.selected = date;
  renderEventsEverywhere();
  toast(wasEdit ? 'Termin gespeichert ✓' : 'Termin eingetragen ✓');
}
export function toggleEventDone(id) {
  const list = getEvents();
  let now = false;
  list.forEach(e => { if (e.id === id) { e.done = !e.done; now = e.done; } });
  saveEvents(list);
  renderEventsEverywhere();
  return now;
}
export function deleteEventFromEditor() {
  if (!evEdit.id) { return; }
  if (!evEdit.delArmed) {
    evEdit.delArmed = true;
    const b = $('#evDeleteBtn'); b.className = 'btn danger confirm'; b.innerHTML = bi('trash', 'Wirklich löschen?');
    clearTimeout(evEdit.delTimer); evEdit.delTimer = setTimeout(disarmDelete, 4000);
    return;
  }
  const id = evEdit.id;
  getEvents().forEach(e => { if (e.id === id) { trashPut('event', e); } });
  saveEvents(getEvents().filter(e => e.id !== id));
  closeEventEditor();
  renderEventsEverywhere();
  toast('Termin gelöscht – 30 Tage im Papierkorb (Einstellungen)');
}

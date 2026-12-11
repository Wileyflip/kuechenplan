/* Küchen-App · views.js – Ansichten Heute, Wochenplan, Rezeptbuch, Wochenzitat */
import { $, $$, DAYS, LS, addDaysISO, dishIcon, esc, fmtLong, fmtShort, fmtTime, getFamSet, ico, isoDate, isoWeek, norm, parseISO, setClass, store, todayISO } from './util.js';
import { archivedCount, catClass, catLabel, cookedOn, currentWeekKey, dateOf, effectiveWeek, getFavs, lastCooked, mondayOfKey, planPositions, recipeCount, recipeList, shiftWeekKey, state, weekCount, weekNum, weekRelText } from './state.js';
import { fmtNum, servingsText } from './cook.js';
import { byTitle } from './planner.js';
import { quoteCardHTML, todayEventsHTML, weekRangeShort, weekRangeText } from './calendar.js';
import { weatherCardInner } from './weather.js';

/* ---------- Gedanke des Tages: „Du bist genug“ & Selbstmitgefühl ---------- */
// Zitate kommen aus plan.json (content.quotes) plus eigene Gedanken der Familie (Einstellungen)
function quotesList() {
  const q = ((state.plan && state.plan.content.quotes) || []).concat(getFamSet().quotes || []);
  return q.length ? q : ['Du bist genug.'];
}
// Jeden Tag ein neuer Gedanke (Tageszähler nach Kalendertag, unabhängig von der Uhrzeit)
function quoteIndex(offset) {
  const d = new Date();
  const n = quotesList().length;
  const base = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) + (offset || 0);
  return ((base % n) + n) % n;
}
export function currentQuote() { return quotesList()[quoteIndex(state.quoteOffset)]; }
/* Button-Inhalt: <button> selbst ist in Safari 9 kein Flex-Container, deshalb ein innerer <span class="bi"> */
export function bi(icon, html, cls) {
  return `<span class="bi${cls ? ` ${cls}` : ''}">${icon ? ico(icon) : ''}${html ? `<span>${html}</span>` : ''}</span>`;
}

/* =========================================================
   Ansicht: Heute & Wochenplan
   ========================================================= */
export function emptyPlanHTML() {
  const loading = state.loading && !state.loadError;
  const text = state.loadError
    ? `Die Datei <code>plan.json</code> konnte nicht geladen werden (${esc(state.loadError)}). Sie muss im selben Ordner wie <code>index.html</code> liegen. Direkt als Datei geöffnet (file://) blockieren manche Browser das Laden – bitte über GitHub Pages öffnen.`
    : (loading ? 'Einen Moment bitte.' : 'Sobald eine <code>plan.json</code> verfügbar ist, erscheint hier der Wochenplan.');
  return `<div class="empty-card"><div class="empty-icon">${ico('calendar')}</div><h2>${loading ? 'Plan wird geladen …' : 'Kein Wochenplan gefunden'}</h2><p>${text}</p>${loading ? '' : `<button class="btn primary xl" data-action="reload">${bi('refresh', 'Erneut versuchen')}</button>`}</div>`;
}

function todayWeekKey() { return shiftWeekKey(currentWeekKey(), state.weekOffset || 0); }
export function weekNavHTML(prefix, key, extra) {
  const isNow = key === currentWeekKey();
  const rel = weekRelText(key);
  return `<div class="wk-nav"><button class="icon-btn" data-action="${prefix}-prev" aria-label="Vorherige Woche">${bi('chevL')}</button><span class="wk-label"><b>KW ${weekNum(key)}</b> <span class="wk-range">${weekRangeText(mondayOfKey(key))}</span><span class="wk-range-s">${weekRangeShort(mondayOfKey(key))}</span>${rel ? `<span class="wk-rel"> · ${rel}</span>` : ''}</span><button class="icon-btn" data-action="${prefix}-next" aria-label="Nächste Woche">${bi('chevR')}</button>${!isNow ? `<button class="btn soft small wk-now" data-action="${prefix}-now" aria-label="Zurück zu dieser Woche" title="Zurück zu dieser Woche">${bi('undo', '<span class="wk-now-txt">Diese Woche</span>')}</button>` : ''}${extra || ''}</div>`;
}

function mealHero(slot, id, changed, iso) {
  const label = slot === 'lunch' ? 'Mittagessen' : 'Abendessen';
  const icon = slot === 'lunch' ? ico('sun') : ico('moon');
  const btnClass = slot === 'lunch' ? 'terra' : 'primary';
  const chg = '';   // keine „geändert“-Markierung – war im Alltag nur verwirrend
  const pick = ` data-date="${iso}" data-slot="${slot}"`;
  if (!id) {
    return `<div class="meal-hero ${slot} empty" data-action="pick"${pick}><div class="meal-label">${icon}${label}${chg}</div><div class="meal-title">Nichts geplant</div><span class="btn soft xl">${bi('plus', 'Gericht auswählen')}</span></div>`;
  }
  const r = state.recipes[id];
  if (!r) {
    return `<div class="meal-hero ${slot} empty" data-action="pick"${pick}><div class="meal-label">${icon}${label}</div><div class="meal-title">Rezept nicht gefunden</div><p class="muted">ID „${esc(id)}“ fehlt.</p><span class="btn soft xl">${bi('edit', 'Anderes Gericht wählen')}</span></div>`;
  }
  const done = cookedOn(id, iso);
  const dish = dishIcon(r.title);
  return `<div class="meal-hero ${slot}" data-action="cook" data-id="${esc(id)}" data-long="pick"${pick}><div class="meal-top"><div class="meal-label">${icon}${label}${chg}</div><span class="mh-top-right"><button class="mh-edit" data-action="pick"${pick} aria-label="Gericht ändern" title="Gericht ändern">${ico('edit')}</button><span class="mh-dish">${ico(dish)}</span></span></div><div class="meal-title">${esc(r.title)}</div><div class="meta-row">${r.prepTime ? `<span>${ico('clock')}${r.prepTime} Min.</span>` : ''}${r.servings ? `<span>${ico('users')}${servingsText(r)}</span>` : ''}<span>${ico('list')}${r.ingredients.length} Zutaten</span>${done ? `<span class="ok">${ico('check')}gekocht</span>` : ''}</div><span class="btn ${btnClass} xl">${bi('pot', 'Jetzt kochen')}</span><span class="mh-water">${ico(dish)}</span></div>`;
}

function wdMeal(slot, id, changed, iso) {
  const label = slot === 'lunch' ? 'Mittag' : 'Abend';
  const pick = ` data-date="${iso}" data-slot="${slot}"`;
  if (!id) {
    return `<button class="wd-meal none" data-action="pick"${pick}><span class="wd-slot">${label}</span><span class="wd-title">${ico('plus')} Gericht wählen</span></button>`;
  }
  const r = state.recipes[id];
  return `<button class="wd-meal ${slot}" data-action="${r ? 'cook' : 'pick'}" data-id="${esc(id)}" data-long="1"${pick}><span class="wd-slot">${r ? ico(dishIcon(r.title)) : ''}${label}</span><span class="wd-title">${r ? esc(r.title) : 'Rezept fehlt'}</span>${r && r.prepTime ? `<span class="wd-time">${ico('clock')}${r.prepTime} Min.${r.servings ? ` · ${fmtNum(r.servings, '')} Port.` : ''}</span>` : ''}</button>`;
}

export function planStatusText() {
  if (state.source === 'network') {
    const upd = state.plan && state.plan.updated;
    return `Plan aktuell · geladen um ${fmtTime(state.fetchedAt)} Uhr${upd ? ` · Stand ${fmtShort(upd)}${parseISO(upd).getFullYear()}` : ''}`;
  }
  if (state.source === 'cache') {
    return `Offline – gespeicherter Plan vom ${state.fetchedAt ? `${fmtShort(new Date(state.fetchedAt))} um ${fmtTime(state.fetchedAt)} Uhr` : 'letzten Abruf'}`;
  }
  return '';
}

function wxCardHTML() { const inner = weatherCardInner(); return `<div class="wx-home" id="wxCard" data-action="wx-open" role="button" tabindex="0"${inner ? '' : ' hidden'}>${inner}</div>`; }
export function renderToday() {
  const el = $('#view-today');
  if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
  const key = todayWeekKey();
  const week = effectiveWeek(key);
  const today = todayISO();
  const i = state.dayIndex;
  const d = DAYS[i];
  const date = dateOf(key, i);
  const iso = isoDate(date);
  const rel = iso === today ? 'Heute' : iso === addDaysISO(today, 1) ? 'Morgen' : iso === addDaysISO(today, -1) ? 'Gestern' : '';
  const html = `<div class="today-top"><div class="day-panel"><div><div class="dp-eyebrow">${rel ? `<span class="dp-rel">${rel}</span>` : ''}KW ${isoWeek(date)}<button class="dp-timer" data-action="timer-open" aria-label="Küchen-Timer">${bi('timer')}</button></div><h1 class="dp-day">${d.long}</h1><div class="dp-date">${fmtLong(date)}</div></div><div class="dp-nav"><button class="dp-arrow" data-action="day-prev" aria-label="Vorheriger Tag">${bi('chevL')}</button><button class="dp-today" data-action="day-today"${iso === today ? ' disabled' : ''}>${bi('', 'Heute')}</button><button class="dp-arrow" data-action="day-next" aria-label="Nächster Tag">${bi('chevR')}</button></div></div>${mealHero('lunch', week[i].lunch, week[i].changed.lunch, iso)}${mealHero('dinner', week[i].dinner, week[i].changed.dinner, iso)}</div><div class="today-row2">${todayEventsHTML()}${quoteCardHTML()}</div>${wxCardHTML()}`;
  el.innerHTML = `<div class="dash" id="dash">${html}</div>`;
  fitDashboard();
}
// Startseite füllt immer genau den Bildschirm (Tablet quer/hoch); auf dem Handy normal scrollen
export function fitDashboard() {
  const d = state.view === 'today' ? $('#dash') : state.view === 'week' ? $('#wkPage') : null;
  if (!d) { return; }
  if (window.innerWidth <= 700) { d.style.minHeight = ''; return; }
  const top = d.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
  d.style.minHeight = `${Math.max(420, window.innerHeight - top - 18)}px`;
}

export function renderWeek() {
  const el = $('#view-week');
  if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
  const key = todayWeekKey();
  const week = effectiveWeek(key);
  const today = todayISO();
  const i = state.dayIndex;
  let html = `<div class="section-head wp-head"><h2>Wochenplan</h2>${weekNavHTML('week', key, `<button class="btn soft small wp-plan" data-action="plan-week" aria-label="Woche planen" data-week="${key}">${bi('edit', '<span class="wp-plan-txt">Planen</span>')}</button>`)}</div>`;
  if (!weekCount(key).planned) {
    html += `<div class="card wk-empty"><p><b>Für KW ${weekNum(key)} ist noch nichts geplant.</b> Tippe auf eine Kachel, um ein Gericht auszuwählen – oder:</p><div class="btn-row"><button class="btn primary" data-action="plan-copy-direct" data-week="${key}">${bi('copy', 'Vorwoche übernehmen')}</button><button class="btn soft" data-action="plan-suggest" data-week="${key}">${bi('star', 'Vorschlag füllen')}</button></div></div>`;
  }
  html += '<div class="week-grid">';
  week.forEach((w, idx) => {
    const dIso = isoDate(w.date);
    const cls = `wd${dIso === today ? ' is-today' : ''}${idx === i && key === todayWeekKey() && dIso === isoDate(dateOf(key, i)) && dIso !== today ? ' is-sel' : ''}`;
    html += `<div class="${cls}"><button class="wd-head" data-action="select-day" data-day="${idx}" title="Auf der Startseite anzeigen"><span class="wd-name">${DAYS[idx].short}</span><span class="wd-date">${fmtShort(w.date)}</span>${dIso === today ? '<span class="wd-today">Heute</span>' : ''}</button>${wdMeal('lunch', w.lunch, w.changed.lunch, dIso)}${wdMeal('dinner', w.dinner, w.changed.dinner, dIso)}</div>`;
  });
  html += `</div><p class="plan-status">Tippen = Kochmodus · gedrückt halten oder ✎ = Gericht ändern · Tag antippen = auf der Startseite zeigen${planStatusText() ? ` · ${esc(planStatusText())}` : ''}</p>`;
  el.innerHTML = `<div class="wk-page" id="wkPage">${html}</div>`;
  fitDashboard();
}

/* =========================================================
   Ansicht: Rezeptbuch
   ========================================================= */
function bookView() { return store.get(LS.bookView, 'grid') === 'list' ? 'list' : 'grid'; }
export function renderBook() {
  const grid = $('#bookGrid');
  const view = bookView();
  $$('#view-book .chip').forEach(c => { setClass(c, 'active', c.getAttribute('data-filter') === state.filter); });
  $$('#view-book .book-view button').forEach(b => { setClass(b, 'active', b.getAttribute('data-v') === view); });
  setClass(grid, 'as-list', view === 'list');
  $('#searchClear').hidden = !state.query;
  if (!recipeCount()) {
    grid.innerHTML = `<div class="empty-state">${state.plan ? 'Noch keine Rezepte vorhanden.' : emptyPlanHTML()}</div>`;
    $('#bookCount').textContent = '';
    return;
  }
  const favs = getFavs();
  const pos = planPositions();
  const q = norm(state.query.trim());
  const words = q ? q.split(/\s+/) : [];
  const list = recipeList().filter(r => {
    if (state.filter === 'quick' && !(r.category === 'mittag' || (r.prepTime && r.prepTime <= 20))) { return false; }
    if (state.filter === 'dinner' && r.category !== 'abend') { return false; }
    if (state.filter === 'fav' && favs.indexOf(r.id) < 0) { return false; }
    if (words.length) {
      const hay = norm([r.title, catLabel(r.category)].concat(r.ingredients.map(x => x.name)).join(' '));
      for (let w = 0; w < words.length; w++) { if (hay.indexOf(words[w]) < 0) { return false; } }
    }
    return true;
  });
  list.sort((a, b) => {
    const pa = pos[a.id];
    const pb = pos[b.id];
    if (pa && pb) { return pa[0].order - pb[0].order; }
    if (pa) { return -1; }
    if (pb) { return 1; }
    const la = lastCooked(a.id) || '';
    const lb = lastCooked(b.id) || '';
    if (la !== lb) { return la < lb ? 1 : -1; }
    return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
  });

  const arch = archivedCount();
  $('#bookCount').textContent = `${list.length} von ${recipeCount()} Rezepten${arch ? ` · ${arch} im Archiv früherer Wochen` : ''}`;

  if (!list.length) {
    grid.innerHTML = `<div class="empty-state">${state.filter === 'fav' && !q ? 'Noch keine Favoriten – tippe auf den Stern bei einem Rezept.' : 'Keine passenden Rezepte gefunden.'}</div>`;
    return;
  }
  if (view === 'list') { grid.innerHTML = bookListHTML(list, pos, favs); return; }
  grid.innerHTML = list.map(r => {
    const p = pos[r.id];
    const lc = lastCooked(r.id);
    const fav = favs.includes(r.id);
    return `<div class="rc ${catClass(r.category)}" data-action="cook" data-id="${esc(r.id)}" data-long="sched"><div class="rc-top"><span class="rc-dish">${ico(dishIcon(r.title))}</span><span class="badge ${catClass(r.category)}">${esc(catLabel(r.category))}</span>${state.myIds[r.id] ? '<span class="badge archive">eigenes</span>' : !state.currentIds[r.id] ? '<span class="badge archive">Archiv</span>' : ''}<button class="rc-plan" data-action="sched" data-id="${esc(r.id)}" aria-label="Einplanen" title="Einplanen">${bi('calendarPlus')}</button><button class="fav${fav ? ' on' : ''}" data-action="fav" data-id="${esc(r.id)}" aria-pressed="${fav}" aria-label="Favorit">${bi('star')}</button></div><h3>${esc(r.title)}</h3><div class="rc-meta">${r.prepTime ? `<span>${ico('clock')}${r.prepTime} Min.</span>` : ''}${r.servings ? `<span>${ico('users')}${servingsText(r)}</span>` : ''}<span>${ico('list')}${r.ingredients.length} Zutaten</span></div><div class="rc-foot">${p ? `<span class="where">${ico('calendar')}${p.map(x => x.text).join(', ')}</span>` : ''}${lc ? `<span class="cooked">${ico('check')}zuletzt gekocht ${fmtShort(lc)}</span>` : ''}</div></div>`;
  }).join('');
}

// Liste: nach Mahlzeit gruppiert, innerhalb alphabetisch – kompakt zum Durchsehen
function bookListHTML(list, pos, favs) {
  const groups = [['mittag', 'Mittag'], ['abend', 'Abend'], ['', 'Sonstiges']];
  let html = '';
  groups.forEach(g => {
    const items = list.filter(r => g[0] ? r.category === g[0] : (r.category !== 'mittag' && r.category !== 'abend')).sort(byTitle);
    if (!items.length) { return; }
    html += `<section class="rl-group"><h3 class="rl-head ${g[0] || 'other'}">${esc(g[1])} <span>${items.length}</span></h3><div class="rl-list">${items.map(r => {
const p = pos[r.id];
const lc = lastCooked(r.id);
const fav = favs.includes(r.id);
const meta = [];
if (r.prepTime) { meta.push(`${r.prepTime} Min.`); }
if (r.servings) { meta.push(servingsText(r)); }
meta.push(`${r.ingredients.length} Zutaten`);
if (lc) { meta.push(`zuletzt ${fmtShort(lc)}`); }
return `<div class="rl-row ${catClass(r.category)}" data-action="cook" data-id="${esc(r.id)}" data-long="sched"><span class="rc-dish">${ico(dishIcon(r.title))}</span><div class="rl-main"><b>${esc(r.title)}</b><small>${esc(meta.join(' · '))}${p ? ` · <span class="where">${esc(p.map(x => x.text).join(', '))}</span>` : ''}${state.myIds[r.id] ? ' · <span class="badge archive">eigenes</span>' : !state.currentIds[r.id] ? ' · <span class="badge archive">Archiv</span>' : ''}</small></div><button class="rc-plan" data-action="sched" data-id="${esc(r.id)}" aria-label="Einplanen" title="Einplanen">${bi('calendarPlus')}</button><button class="fav${fav ? ' on' : ''}" data-action="fav" data-id="${esc(r.id)}" aria-pressed="${fav}" aria-label="Favorit">${bi('star')}</button></div>`;
}).join('')}</div></section>`;
  });
  return html;
}

/* Küchen-App · views.js – Ansichten Heute, Wochenplan, Rezeptbuch, Wochenzitat */
import { $, $$, DAYS, LS, addDaysISO, dishIcon, esc, fmtLong, fmtShort, fmtTime, getFamSet, ico, isoDate, isoWeek, norm, parseISO, setClass, slug, store, todayISO } from './util.js';
import { catClass, catLabel, cookedOn, currentWeekKey, dateOf, effectiveWeek, getFavs, lastCooked, mondayOfKey, planPositions, recipeCount, recipeList, shiftWeekKey, state, weekCount, weekNum, weekRelText } from './state.js';
import { servingsText } from './cook.js';
import { byTitle, canUndoPlan, planUi } from './planner.js';
import { quoteCardHTML, todayEventsHTML, weekRangeShort, weekRangeText } from './calendar.js';
import { leftoverWarnings } from './shopping.js';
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
  return `<div class="wk-nav"><button class="icon-btn" data-action="${prefix}-prev" aria-label="Vorherige Woche">${bi('chevL')}</button><span class="wk-label"><b>KW ${weekNum(key)}</b> <span class="wk-range">${weekRangeText(mondayOfKey(key))}</span><span class="wk-range-s">${weekRangeShort(mondayOfKey(key))}</span>${rel ? `<span class="wk-rel"> · ${rel}</span>` : ''}</span><button class="icon-btn" data-action="${prefix}-next" aria-label="Nächste Woche">${bi('chevR')}</button>${!isNow ? `<button class="btn soft small wk-now" data-action="${prefix}-now" aria-label="Zurück zu dieser Woche" title="Zurück zu dieser Woche">${bi('calendarDays', '<span class="wk-now-txt">Diese Woche</span>')}</button>` : ''}${extra || ''}</div>`;
}

function mealHero(slot, id, changed, iso) {
  const label = slot === 'lunch' ? 'Mittagessen' : 'Abendessen';
  const icon = slot === 'lunch' ? ico('sun') : ico('moon');
  const btnClass = slot === 'lunch' ? 'terra' : 'primary';
  const chg = changed ? '<span class="meal-change">Angepasst</span>' : '';
  const pick = ` data-date="${iso}" data-slot="${slot}"`;
  if (!id) {
    return `<div class="meal-hero ${slot} empty" data-action="pick"${pick}><div class="meal-label">${icon}${label}${chg}</div><div class="meal-title">Nichts geplant</div><button class="btn soft xl">${bi('plus', 'Gericht auswählen')}</button></div>`;
  }
  const r = state.recipes[id];
  if (!r) {
    return `<div class="meal-hero ${slot} empty" data-action="pick"${pick}><div class="meal-label">${icon}${label}</div><div class="meal-title">Rezept nicht gefunden</div><p class="muted">ID „${esc(id)}“ fehlt.</p><button class="btn soft xl">${bi('edit', 'Anderes Gericht wählen')}</button></div>`;
  }
  const done = cookedOn(id, iso);
  return `<div class="meal-hero ${slot}" data-action="cook" data-id="${esc(id)}" data-long="pick"${pick}>
    <div class="meal-top">
      <div class="meal-label">${icon}${label}${chg}</div>
      <button class="mh-edit" data-action="pick"${pick} aria-label="${label} ändern" title="Gericht ändern">${ico('edit')}</button>
    </div>
    <div class="meal-title">${esc(r.title)}</div>
    ${recipePhoto(r, { cook: true })}
    <div class="meta-row">
      ${r.prepTime ? `<span>${ico('clock')}${r.prepTime} Min.</span>` : ''}
      ${r.servings ? `<span>${ico('users')}${servingsText(r)}</span>` : ''}
      <span class="ingredient-count">${ico('list')}${r.ingredients.length} ${r.ingredients.length === 1 ? 'Zutat' : 'Zutaten'}</span>
      ${done ? `<span class="ok">${ico('check')}gekocht</span>` : ''}
    </div>
    <button class="btn ${btnClass} xl" aria-label="Jetzt kochen – ${esc(r.title)}">${bi('pot', 'Jetzt kochen')}</button>
  </div>`;
}

function weekMeal(day, slot, edit) {
  const iso = isoDate(day.date);
  const id = day[slot];
  const r = id && state.recipes[id];
  const label = slot === 'lunch' ? 'Mittag' : 'Abend';
  const action = r && !edit ? 'cook' : 'pick';
  const title = r ? esc(r.title) : id ? 'Rezept fehlt' : 'Gericht wählen';
  const changed = day.changed[slot];
  const time = r?.prepTime ? `<span class="wd-time">${ico('clock')}${r.prepTime} Min.</span>` : '';
  return `<button class="wd-meal ${slot}${edit ? ' plan-cell' : ''}${r ? '' : ' none'}"
    data-action="${action}" data-date="${iso}" data-slot="${slot}" data-id="${esc(id)}"${action === 'cook' ? ' data-long="pick"' : ''}
    aria-label="${fmtShort(day.date)} ${label} · ${title}${changed ? ', angepasst' : ''}${edit ? ', bearbeiten' : ''}">
    <span class="wd-symbol">${ico(r ? dishIcon(r.title) : 'plus')}</span>
    <span class="wd-slot">${ico(slot === 'lunch' ? 'sun' : 'moon')}${label}</span>
    <span class="wd-title">${title}</span>${time}
    ${edit || changed ? `<span class="wd-pencil${changed ? ' changed' : ''}" title="${changed ? 'Angepasst' : 'Bearbeiten'}">${ico('edit')}</span>` : ''}
  </button>`;
}

export function planStatusText() {
  if (state.source === 'network') {
    const upd = state.plan && state.plan.updated;
    return `Daten geladen um ${fmtTime(state.fetchedAt)} Uhr${upd ? ` · Stand ${fmtShort(upd)}${parseISO(upd).getFullYear()}` : ''}`;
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
  const html = `<div class="today-top">
    <div class="day-panel">
      <div class="dp-info">
        <div class="dp-eyebrow">${rel ? `<span class="dp-rel">${rel}</span>` : ''}KW ${isoWeek(date)}</div>
        <h1 class="dp-day">${d.long}</h1>
        <div class="dp-date">${fmtLong(date)}</div>
      </div>
      <div class="dp-tools">
        <button class="dp-timer" data-action="timer-open" aria-label="Küchen-Timer">${bi('timer')}</button>
        <button class="dp-settings" data-action="settings" aria-label="Einstellungen">${bi('gear')}</button>
      </div>
      <div class="dp-nav">
        <button class="dp-arrow" data-action="day-prev" aria-label="Vorheriger Tag">${bi('chevL')}</button>
        <button class="dp-today" data-action="day-today" aria-label="Zurück zu heute"${iso === today ? ' disabled' : ''}>${bi('', 'Heute')}</button>
        <button class="dp-arrow" data-action="day-next" aria-label="Nächster Tag">${bi('chevR')}</button>
      </div>
    </div>
    ${mealHero('lunch', week[i].lunch, week[i].changed.lunch, iso)}
    ${mealHero('dinner', week[i].dinner, week[i].changed.dinner, iso)}
  </div><div class="today-row2">${todayEventsHTML()}${quoteCardHTML()}</div>${wxCardHTML()}`;
  el.innerHTML = `<div class="dash" id="dash">${html}</div>`;
  fitDashboard();
}
// Startseite füllt immer genau den Bildschirm (Tablet quer/hoch); auf dem Handy normal scrollen
export function fitDashboard(view = state.view, previewTop) {
  const d = view === 'today' ? $('#dash') : view === 'week' || view === 'edit' ? $('#view-' + view + ' .wk-page') : null;
  if (!d) { return; }
  if (window.innerWidth <= 700) { d.style.minHeight = ''; return; }
  const top = previewTop ?? (d.getBoundingClientRect().top + window.scrollY);
  // Beim Drehen passt der Browser die Höhe schon vor dem nächsten resize-Callback an.
  d.style.minHeight = `max(420px, 100dvh - ${top + 18}px)`;
}

function editControls(key, cnt) {
  const a = planUi.armed;
  if (a && a.key === key) {
    const prompt = { copy: 'durch die Vorwoche ersetzen', clear: 'vollständig leeren', revert: 'auf den Originalplan zurücksetzen' };
    return `<div class="plan-tools confirm-week" role="alert">
      <b>KW ${weekNum(key)} ${prompt[a.action]}?</b>
      <button class="btn small soft" data-action="plan-cancel">Abbrechen</button>
      <button class="btn small danger" data-action="plan-confirm" data-week="${key}" data-operation="${a.action}">Ja, ${a.action === 'clear' ? 'leeren' : 'ersetzen'}</button>
    </div>`;
  }
  const action = (name, icon, label) => `<button class="btn soft small" data-action="plan-${name}" data-week="${key}">${bi(icon, label)}</button>`;
  return `<div class="plan-tools">
    ${action('copy', 'copy', 'Vorwoche übernehmen')}
    ${cnt.planned < 14 ? action('suggest', 'star', 'Lücken füllen') : ''}
    ${cnt.changed ? action('revert', 'undo', 'Originalplan') : ''}
    ${cnt.planned ? action('clear', 'trash', 'Woche leeren') : ''}
  </div>`;
}

// Übersicht und Bearbeitung verwenden dieselben Tage, Spalten und dieselbe Woche.
export function renderWeek() { renderWeekPage(false); }
export function renderWeekPage(edit) {
  const el = $(edit ? '#view-edit' : '#view-week');
  if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
  const key = todayWeekKey();
  const week = effectiveWeek(key);
  const today = todayISO();
  const cnt = weekCount(key);
  const controls = `<div class="week-actions">
    ${canUndoPlan(key) ? `<button class="btn small soft" data-action="plan-undo" aria-label="Rückgängig" title="Rückgängig" data-week="${key}">${bi('undo', 'Rückgängig')}</button>` : ''}
    ${!edit && cnt.planned && isoDate(week[6].date) >= today ? `<button class="btn small soft" data-action="shop-for-week" aria-label="Für diese Woche einkaufen" title="Für diese Woche einkaufen" data-week="${key}">${bi('cart','Einkauf')}</button>` : ''}
    ${edit ? `<button class="btn small primary ph-back" data-action="view" data-view="week">${bi('check','Fertig')}</button>` :
      `<button class="btn small primary" data-action="plan-week" aria-label="Wochenplan bearbeiten" data-week="${key}">${bi('edit', 'Bearbeiten')}</button>`}
  </div>`;
  const rows = week.map((w, i) => {
    const current = isoDate(w.date) === today;
    return `<div class="wd${current ? ' is-today' : ''}">
      <button class="wd-head" data-action="select-day" data-day="${i}" aria-label="${DAYS[i].long} ${fmtShort(w.date)} auf der Startseite anzeigen"${current ? ' aria-current="date"' : ''}>
        <span class="wd-name">${DAYS[i].short}</span><span class="wd-date">${fmtShort(w.date)}</span>${current ? '<span class="wd-today">Heute</span>' : ''}
      </button>${weekMeal(w, 'lunch', edit)}${weekMeal(w, 'dinner', edit)}
    </div>`;
  }).join('');
  const warnings = leftoverWarnings(key).map(w => `<p class="leftover-warning" role="status">${esc(w.message)}</p>`).join('');
  const copy = !cnt.planned && !edit && weekCount(shiftWeekKey(key, -1)).planned ?
    `<button class="btn soft small" data-action="plan-copy-direct" data-week="${key}">${bi('copy', 'Vorwoche übernehmen')}</button>` : '';
  const count = cnt.planned ? `${cnt.planned} von 14 geplant` : 'Noch nichts geplant';
  el.innerHTML = `<div class="wk-page" id="${edit ? 'editPage' : 'wkPage'}">
    <div class="week-top">
      <div class="ph-title"><h2>Wochenplan</h2><p>${count}${cnt.changed ? ` · ${cnt.changed} angepasst` : ''}</p></div>
      ${weekNavHTML(edit ? 'plan-w' : 'week', key, '')}${controls}
    </div>
    ${edit ? editControls(key, cnt) : copy ? `<div class="week-empty">${copy}</div>` : ''}${warnings}
    <div class="week-columns"><span>Tag</span><span>${ico('sun')}Mittagessen</span><span>${ico('moon')}Abendessen</span></div>
    <div class="week-grid">${rows}</div>
  </div>`;
  fitDashboard();
}

/* =========================================================
   Ansicht: Rezeptbuch
   ========================================================= */
function bookView() {
  const view = store.get(LS.bookView, 'grid');
  return ['list', 'photos'].includes(view) ? view : 'grid';
}

// Pro Bilddatei neun Motive, zeilenweise ab Null. Die Zuordnung gilt auch
// für eigene Fassungen. Importe mit neuer ID erkennen wir am vollständigen Titel.
const photoTiles = new Map();
const idsByTitle = new Map();
function photoKey(text) {
  return slug(text).replace(/-doppelte-menge$/, '').replace(/-und-/g, '-')
    .replace(/-vom-(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/, '-vom-vortag')
    .replace(/-/g, '').replace(/([aou])e/g, '$1');
}
[
  [0, 'bananen-hafer-pancakes', 'Goldene Bananen-Hafer-Pancakes'],
  [1, 'ofen-lachs-suesskartoffel-stampf', 'Ofen-Lachs mit Zitronen-Kräuter-Kruste & Süßkartoffel-Stampf'],
  [2, 'suesskartoffel-roesti-taler', 'Süßkartoffel-Rösti-Taler mit geriebenem Apfel'],
  [3, 'karotten-fenchel-ofenrisotto', 'Karotten-Fenchel-Ofen-Risotto mit Parmesan'],
  [4, 'kartoffel-karotten-cremesuppe', 'Milde Kartoffel-Karotten-Cremesuppe mit Weißbrotwürfeln'],
  [5, 'kartoffel-karotten-gratin', 'Butterweiches Kartoffel-Karotten-Gratin'],
  [6, 'karotten-linsen-bolognese', 'Cremige Karotten-Linsen-Bolognese mit Nudeln'],
  [7, 'apfel-bananen-pfanne', 'Gedünstete Apfel-Bananen-Pfanne mit Zwieback-Bröseln'],
  [8, 'kritharaki-kuerbis-karotten', 'Milde Kritharaki mit Kürbis-Karotten-Soße'],
  [10, 'pasta-paprika-karotten-feta', 'Pasta mit gerösteter Paprika-Karotten-Soße & Feta'],
  [11, 'milchreis-zimt-apfelmark', 'Milchreis mit Zimt-Apfelmark'],
  [13, 'rote-linsen-bolognese', 'Rote-Linsen-Bolognese mit Pasta'],
  [14, 'ofen-lachs-kartoffelbett', 'Ofen-Lachs auf Kartoffelbett'],
  [16, 'ruehrei-kartoffelstampf', 'Cremiges Rührei mit Kartoffelstampf'],
  [17, 'warmer-griessbrei', 'Warmer Grießbrei mit Apfelmark'],
  [18, 'kartoffel-karotten-suppe-vortag', 'Aufgewärmte Kartoffel-Karotten-Suppe vom Mittwoch'],
  [19, 'kartoffel-karotten-gratin-mealprep', 'Kartoffel-Karotten-Gratin (Meal-Prep)'],
  [20, 'karotten-fenchel-ofenrisotto-mealprep', 'Karotten-Fenchel-Ofen-Risotto (Meal-Prep)'],
  [21, 'kartoffel-karotten-quiche', 'Bunte Kartoffel-Karotten-Quiche ohne Boden'],
  [22, 'pfannen-quesadillas', 'Schnelle Pfannen-Quesadillas'],
  [23, 'veggie-bauerneintopf', 'Veggie-Bauerneintopf'],
  // 24–26 sind die neutralen Symbolbilder.
  [27, 'gnocchi-frischkaese-spinat', 'Gnocchi-Pfanne mit mildem Frischkäse, Babyspinat & Cocktailtomaten'],
  [28, 'blumenkohl-kartoffel-suppe', 'Cremige Blumenkohl-Kartoffel-Suppe mit Backerbsen'],
  [29, 'blumenkohl-kartoffel-suppe-vortag', 'Aufgewärmte Blumenkohl-Kartoffel-Suppe vom Montag'],
  [30, 'ofen-lachs-couscous', 'Ofen-Lachsfilet mit Couscous & weich gedünsteten Karottenscheiben'],
  [31, 'erbsen-kritharaki', 'Cremige Erbsen-Kritharaki mit Frischkäse'],
  [32, 'mais-zucchini-taler', 'Süße Mais-Zucchini-Taler mit mildem Joghurt-Dip'],
  [33, 'mais-zucchini-taler-vortag', 'Mais-Zucchini-Taler vom Mittwoch mit Joghurt-Dip'],
  [34, 'milchreis-beerenkompott', 'Milchreis mit warmem Beerenkompott'],
  [35, 'unterwegs-box-pizzaschnecken', 'Unterwegs-Box: Blätterteig-Pizzaschnecken mit Gurkensticks & Obst'],
].forEach(([tile, id, title]) => {
  photoTiles.set(id, tile);
  idsByTitle.set(photoKey(title), id);
  idsByTitle.set(photoKey(id), id);
});

// Beim Import können dieselben Gerichte andere IDs erhalten.
function knownId({ id, title }) {
  return photoTiles.has(id) ? id : idsByTitle.get(photoKey(title)) || id;
}
function recipePhoto(recipe, { cook = false } = {}) {
  const { title } = recipe;
  const tile = photoTiles.get(knownId(recipe));
  const icon = dishIcon(title);
  // Bei noch unbekannten Gerichten keine fremde Mahlzeit als Rezeptfoto ausgeben.
  const i = tile ?? (icon === 'pasta' ? 26 : /apfel|birne|beere|obst|frucht/.test(norm(title)) ? 25 : 24);
  const pos = ['0.5%', '50%', '99.5%'];
  const label = tile === undefined ? '<span class="rc-sample">Symbolbild</span>' : '';
  const sheet = `sheet-${1 + Math.floor(i / 9)}`;
  const tileStyle = `--tile:${pos[i % 3]} ${pos[Math.floor(i / 3) % 3]}`;
  // Die Schaltfläche löst auch unter mobilem WebKit die Kochaktion der Karte aus.
  if (cook) {
    return `<button type="button" class="meal-photo ${sheet}" style="${tileStyle}" aria-label="Kochmodus öffnen – ${esc(title)}">${ico(icon)}${label}</button>`;
  }
  return `<div class="rc-photo ${sheet}" style="${tileStyle}">${ico(icon)}${label}</div>`;
}
// Nur die Darstellung bündeln. Wochenplan, Favoriten, Mengen und Einkaufslogik
// verwenden immer die ID der tatsächlich ausgewählten Fassung.
const variantChoice = new Map();
const reheatedFrom = new Map([
  ['kartoffel-karotten-suppe-vortag', 'kartoffel-karotten-cremesuppe'],
  ['blumenkohl-kartoffel-suppe-vortag', 'blumenkohl-kartoffel-suppe'],
  ['mais-zucchini-taler-vortag', 'mais-zucchini-taler']
]);

function recipeVariants(recipes) {
  // Nur eindeutig vorhandene Grundrezepte verbinden. Aus Resten kann auch ein
  // anderes Gericht werden (z. B. Rösti aus Stampf), daher genügt leftoverFrom allein nicht.
  const byId = new Map();
  const byTitle = new Map();
  const remember = (map, key, r) => map.set(key, map.has(key) ? null : r);
  recipes.forEach(r => {
    remember(byId, knownId(r), r);
    remember(byTitle, slug(r.title).replace(/-doppelte-menge$/, ''), r);
  });
  const variants = new Map();
  for (const r of recipes) {
    const id = knownId(r);
    const standard = id.replace(/[-_]meal[-_]?prep$/i, '');
    const prep = standard !== id;
    let base = byId.get(prep ? standard : reheatedFrom.get(id));
    if (!base && !prep) {
      // Weitere Importe nur bei passendem Gericht und ausdrücklichem Aufwärmhinweis.
      const title = slug(r.title);
      const fresh = title.replace(/^aufgewae?rmt(?:e|er|es)?-/, '')
        .replace(/-vom-(?:vortag|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b/, '')
        .replace(/-aufwae?rmen$/, '');
      if (fresh && fresh !== title) { base = byTitle.get(fresh); }
    }
    if (base && base !== r) {
      variants.set(r.id, { base: base.id, label: prep ? 'Meal-Prep' : 'Aufwärmen' });
    }
  }
  return variants;
}

function groupRecipes(recipes, variants) {
  const groups = new Map();
  recipes.forEach(r => {
    const key = variants.get(r.id)?.base || r.id;
    if (!groups.has(key)) { groups.set(key, []); }
    groups.get(key).push(r);
  });
  return groups;
}
export function chooseVariant(select) {
  const base = select.dataset.base;
  variantChoice.set(base, select.value);
  renderBook();
  const next = $$('.recipe-variant').find(el => el.dataset.base === base);
  if (next) {
    next.focus({ preventScroll: true });
    // Listenzeilen können beim Wechsel von Abend auf Mittag die Rubrik wechseln.
    const box = next.getBoundingClientRect();
    if (box.top < $('.book-toolbar').getBoundingClientRect().bottom || box.bottom > window.innerHeight - 90) {
      next.scrollIntoView({ block: 'center' });
    }
  }
}
function variantPicker(r, base, options, variants, compact) {
  if (options.length < 2) { return ''; }
  const reheat = options.some(item => variants.get(item.id)?.label === 'Aufwärmen');
  const labels = options.map(item => {
    const name = variants.get(item.id)?.label || (reheat ? 'Frisch kochen' : 'Standard');
    const label = compact ? name : [name, servingsText(item)].filter(Boolean).join(' · ');
    return `<option value="${esc(item.id)}"${item.id === r.id ? ' selected' : ''}>${esc(label)}</option>`;
  });
  return `<select class="recipe-variant" data-action="recipe-variant" data-base="${esc(base)}" aria-label="Variante für ${esc(r.title)}">${labels.join('')}</select>`;
}
export function renderBook() {
  const grid = $('#bookGrid');
  const view = bookView();
  $$('#view-book .chip').forEach(c => { setClass(c, 'active', c.getAttribute('data-filter') === state.filter); });
  $$('#view-book .book-view button').forEach(b => {
    const active = b.dataset.v === view;
    setClass(b, 'active', active);
    b.setAttribute('aria-pressed', String(active));
  });
  setClass(grid, 'as-list', view === 'list');
  $('#searchClear').hidden = !state.query;
  if (!recipeCount()) {
    grid.innerHTML = `<div class="empty-state">${state.plan ? 'Noch keine Rezepte vorhanden.' : emptyPlanHTML()}</div>`;
    $('#bookCount').textContent = '';
    return;
  }
  const favs = getFavs();
  const pos = planPositions();
  const q = norm(state.query.trim()).replace(/meal[ -]?prep/g, 'mealprep');
  const words = q ? q.split(/\s+/) : [];
  const all = recipeList();
  const variants = recipeVariants(all);
  const matches = all.filter(r => {
    if (state.filter === 'quick' && !(r.category === 'mittag' || (r.prepTime && r.prepTime <= 20))) { return false; }
    if (state.filter === 'dinner' && r.category !== 'abend') { return false; }
    if (state.filter === 'fav' && favs.indexOf(r.id) < 0) { return false; }
    if (words.length) {
      const hay = norm([r.title, catLabel(r.category), variants.get(r.id)?.label].concat(r.ingredients.map(x => x.name)).join(' ')).replace(/meal[ -]?prep/g, 'mealprep');
      for (let w = 0; w < words.length; w++) { if (hay.indexOf(words[w]) < 0) { return false; } }
    }
    return true;
  });
  matches.sort((a, b) => {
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

  const groups = groupRecipes(matches, variants);
  const pickers = new Map();
  const list = Array.from(groups, ([base, options]) => {
    const scheduled = options.find(r => pos[r.id]);
    options.sort((a, b) => Number(b.id === base) - Number(a.id === base));
    const selected = options.find(r => r.id === variantChoice.get(base)) || scheduled || options[0];
    pickers.set(selected.id, variantPicker(selected, base, options, variants, view === 'list'));
    return selected;
  });
  const total = groupRecipes(all, variants).size;
  const extra = matches.length - list.length;
  const count = list.length === total ? `${total} ${total === 1 ? 'Gericht' : 'Gerichte'}` :
    `${list.length} von ${total} ${total === 1 ? 'Gericht' : 'Gerichten'}`;
  $('#bookCount').textContent = count + (extra ? ` · ${extra} weitere Variante${extra > 1 ? 'n' : ''}` : '');

  if (!list.length) {
    grid.innerHTML = `<div class="empty-state">${state.filter === 'fav' && !q ? 'Noch keine Favoriten – tippe auf den Stern bei einem Rezept.' : 'Keine passenden Rezepte gefunden.'}</div>`;
    return;
  }
  if (view === 'list') { grid.innerHTML = bookListHTML(list, pos, favs, pickers); return; }
  grid.innerHTML = list.map(r => {
    const p = pos[r.id];
    const lc = lastCooked(r.id);
    const fav = favs.includes(r.id);
    const photo = view === 'photos' ? recipePhoto(r) : '';
    const picker = pickers.get(r.id);
    return `<div class="rc ${catClass(r.category)}" data-action="cook" data-id="${esc(r.id)}" data-long="sched">${photo}<div class="rc-top">${photo ? '' : `<span class="rc-dish">${ico(dishIcon(r.title))}</span>`}<span class="badge ${catClass(r.category)}">${esc(catLabel(r.category))}</span>${state.myIds[r.id] ? '<span class="badge archive">eigenes</span>' : !state.currentIds[r.id] ? '<span class="badge archive">Archiv</span>' : ''}<button class="rc-plan" data-action="sched" data-id="${esc(r.id)}" aria-label="Einplanen" title="Einplanen">${bi('calendarPlus')}</button><button class="fav${fav ? ' on' : ''}" data-action="fav" data-id="${esc(r.id)}" aria-pressed="${fav}" aria-label="Favorit">${bi('star')}</button></div><h3><button class="recipe-title">${esc(r.title)}</button></h3>${picker}<div class="rc-meta">${r.prepTime ? `<span>${ico('clock')}${r.prepTime} Min.</span>` : ''}${r.servings && !picker ? `<span>${ico('users')}${servingsText(r)}</span>` : ''}<span>${ico('list')}${r.ingredients.length} ${r.ingredients.length === 1 ? 'Zutat' : 'Zutaten'}</span></div><div class="rc-foot">${p ? `<span class="where">${ico('calendar')}${p.map(x => x.text).join(', ')}</span>` : ''}${lc ? `<span class="cooked">${ico('check')}zuletzt gekocht ${fmtShort(lc)}</span>` : ''}</div></div>`;
  }).join('');
}

// Liste: nach Mahlzeit gruppiert, innerhalb alphabetisch – kompakt zum Durchsehen
function bookListHTML(list, pos, favs, pickers) {
  const categories = [['mittag', 'Mittag'], ['abend', 'Abend'], ['', 'Sonstiges']];
  let html = '';
  categories.forEach(g => {
    const items = list.filter(r => g[0] ? r.category === g[0] : (r.category !== 'mittag' && r.category !== 'abend')).sort(byTitle);
    if (!items.length) { return; }
    html += `<section class="rl-group"><h3 class="rl-head ${g[0] || 'other'}">${esc(g[1])} <span>${items.length}</span></h3><div class="rl-list">${items.map(r => {
const p = pos[r.id];
const lc = lastCooked(r.id);
const fav = favs.includes(r.id);
const meta = [];
if (r.prepTime) { meta.push(`${r.prepTime} Min.`); }
if (r.servings) { meta.push(servingsText(r)); }
meta.push(`${r.ingredients.length} ${r.ingredients.length === 1 ? 'Zutat' : 'Zutaten'}`);
if (lc) { meta.push(`zuletzt ${fmtShort(lc)}`); }
return `<div class="rl-row ${catClass(r.category)}" data-action="cook" data-id="${esc(r.id)}" data-long="sched"><span class="rc-dish">${ico(dishIcon(r.title))}</span><div class="rl-main"><b><button class="recipe-title">${esc(r.title)}</button></b><small>${esc(meta.join(' · '))}${p ? ` · <span class="where">${esc(p.map(x => x.text).join(', '))}</span>` : ''}${state.myIds[r.id] ? ' · <span class="badge archive">eigenes</span>' : !state.currentIds[r.id] ? ' · <span class="badge archive">Archiv</span>' : ''}</small>${pickers.get(r.id)}</div><button class="rc-plan" data-action="sched" data-id="${esc(r.id)}" aria-label="Einplanen" title="Einplanen">${bi('calendarPlus')}</button><button class="fav${fav ? ' on' : ''}" data-action="fav" data-id="${esc(r.id)}" aria-pressed="${fav}" aria-label="Favorit">${bi('star')}</button></div>`;
}).join('')}</div></section>`;
  });
  return html;
}

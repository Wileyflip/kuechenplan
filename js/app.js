/* =========================================================
   Küchen-App · modernes JavaScript (ab Safari 16.4 / aktuelles Chrome)
   Kein Build-Schritt: diese Datei läuft direkt so im Browser.
   ========================================================= */
(() => {
  'use strict';
  if (window.__kuecheOld) { return; }

  /* ---------- Hilfsfunktionen ---------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return [...(root || document).querySelectorAll(sel)]; }
  const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]); }
  function pad(n) { return n < 10 ? `0${n}` : String(n); }
  function hasOwn(o, k) { return Object.hasOwn(o, k); }
  const isArray = Array.isArray;
  function setClass(el, cls, on) { if (el) { el.classList.toggle(cls, !!on); } }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function firstIndex(arr, fn) { return arr.findIndex(fn); }

  const NORM_MAP = { 'ä': 'a', 'ö': 'o', 'ü': 'u', 'ß': 'ss', 'é': 'e', 'è': 'e', 'ê': 'e', 'à': 'a', 'á': 'a', 'â': 'a', 'î': 'i', 'ï': 'i', 'ô': 'o', 'û': 'u', 'ç': 'c', 'ñ': 'n' };
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[äöüßéèêàáâîïôûçñ]/g, c => NORM_MAP[c]); }
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) | 0; } return (h >>> 0).toString(36); }

  /* ---------- Datum ---------- */
  const DAYS = [
    { key: 'monday',    de: 'montag',     short: 'Mo', long: 'Montag' },
    { key: 'tuesday',   de: 'dienstag',   short: 'Di', long: 'Dienstag' },
    { key: 'wednesday', de: 'mittwoch',   short: 'Mi', long: 'Mittwoch' },
    { key: 'thursday',  de: 'donnerstag', short: 'Do', long: 'Donnerstag' },
    { key: 'friday',    de: 'freitag',    short: 'Fr', long: 'Freitag' },
    { key: 'saturday',  de: 'samstag',    short: 'Sa', long: 'Samstag' },
    { key: 'sunday',    de: 'sonntag',    short: 'So', long: 'Sonntag' }
  ];
  const SLOTS = [['lunch', 'Mittag'], ['dinner', 'Abend']];
  const WEEKDAY_DOT = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

  function todayIndex() { return (new Date().getDay() + 6) % 7; }
  function isoDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function todayISO() { return isoDate(new Date()); }
  function parseISO(s) { const p = String(s).split('-'); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
  function fmtTime(ts) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
  function fmtShort(d) { if (typeof d === 'string') { d = parseISO(d); } return `${d.getDate()}.${d.getMonth() + 1}.`; }
  function fmtLong(d) { return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
  function fmtTop(d) { return `${WEEKDAY_DOT[d.getDay()]}, ${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]}`; }
  function mondayOfThisWeek() { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate()); d.setDate(d.getDate() - todayIndex()); return d; }
  function dateForIndex(i) { const d = mondayOfThisWeek(); d.setDate(d.getDate() + i); return d; }
  function isoWeek(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 86400000 + 1) / 7);
  }
  function isoWeekYear(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    return t.getUTCFullYear();
  }
  const DAY_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  function addDaysISO(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoDate(d); }
  function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function fmtDayLong(d) { return `${DAY_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`; }

  /* ---------- Icons ---------- */
  const ICONS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6M12 2v3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>',
    chevL: '<path d="M15 18l-6-6 6-6"/>',
    chevR: '<path d="M9 18l6-6-6-6"/>',
    chevD: '<path d="M6 9l6 6 6-6"/>',
    star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    book: '<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6.5A2.5 2.5 0 0 0 4 20.5 2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    cart: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pot: '<path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M2 10h20M9 6.5c0-1 1-1.2 1-2.5M14 6.5c0-1 1-1.2 1-2.5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    pause: '<path d="M9 5v14M15 5v14"/>',
    play: '<path d="M7 4.5l12 7.5-12 7.5z"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M16 4.5a3 3 0 0 1 0 6M21 20c0-2.6-1.6-4.8-4-5.6"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
    share: '<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    calendarDays: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M7.5 14h.01M12 14h.01M16.5 14h.01M7.5 17.5h.01M12 17.5h.01"/>',
    /* Gericht-Icons */
    fish: '<path d="M2.5 12c2.2-3.6 6-5.6 10-4.6 1.7.4 3.2 1.4 4.3 2.6L21 7.5v9l-4.2-2.5c-1.1 1.2-2.6 2.2-4.3 2.6-4 1-7.8-1-10-4.6z"/><circle cx="7.3" cy="11.2" r=".9"/>',
    soup: '<path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M8.5 21h7"/><path d="M9 3.5c-.8 1 .8 2 0 3.5M12.5 3c-.8 1 .8 2 0 3.5M16 3.5c-.8 1 .8 2 0 3.5"/>',
    bowl: '<path d="M3 12h18a9 9 0 0 1-18 0z"/><path d="M8.5 21h7"/><path d="M5.5 12c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5"/><path d="M14.5 5.5l4.5-3"/>',
    pasta: '<circle cx="12" cy="13.5" r="7.5"/><path d="M8.5 13.5c0-1.9 1.6-3.3 3.5-3.3s3.5 1.4 3.5 3.3-1.6 3-3.5 3-2.3-.9-2.3-1.8.8-1.4 1.8-1.4"/><path d="M14.5 2.5l-1.3 4.2M17.5 3.2l-2 4"/>',
    pan: '<circle cx="10" cy="13" r="7"/><path d="M16.2 9.8L22 5.5"/><circle cx="10" cy="13" r="2.6"/>',
    oven: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 8h18"/><rect x="7" y="11" width="10" height="6.5" rx="1"/><path d="M7 5.5h.01M10.5 5.5h.01M17 5.5h.01"/>',
    /* Wetter-Icons */
    cloud: '<path d="M7 19h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.3 10.3 4.4 4.4 0 0 0 7 19z"/>',
    cloudSun: '<path d="M9.5 20H18a3.5 3.5 0 0 0 .5-6.96 5 5 0 0 0-9.4-1.04A3.9 3.9 0 0 0 9.5 20z"/><path d="M6 3v1.5M2 7h1.5M3.2 4.2l1 1M8.8 4.2l-1 1"/><path d="M3.6 10.4A3 3 0 0 1 8.4 6.6"/>',
    fog: '<path d="M5 8h14M3 12h18M5 16h14M8 20h8"/>',
    rain: '<path d="M7 15h10.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 6.6 7.3 3.9 3.9 0 0 0 7 15z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/>',
    snow: '<path d="M7 15h10.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 6.6 7.3 3.9 3.9 0 0 0 7 15z"/><path d="M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21.5h.01M14 21.5h.01"/>',
    storm: '<path d="M7 15h10.5a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 6.6 7.3 3.9 3.9 0 0 0 7 15z"/><path d="M12.5 15.5l-2 3.5h3l-2 3.5"/>',
    calendarPlus: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
  };
  function ico(n, cls) { return `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`; }

  /* ---------- Gericht-Icon aus dem Rezepttitel ---------- */
  const DISH_RULES = [
    [/lachs|fisch|forelle|thunfisch|garnele|kabeljau/, 'fish'],
    [/suppe|eintopf/, 'soup'],
    [/risotto|milchreis|reis|bowl|porridge|brei/, 'bowl'],
    [/pasta|nudel|spaghetti|kritharaki|bolognese|lasagne|penne|gnocchi|spatzle|tortellini/, 'pasta'],
    [/ofen|gratin|quiche|auflauf|uberbacken|blech|pizza/, 'oven'],
    [/pfanne|pancake|quesadilla|rosti|omelett|taler|frikadelle|schnitzel|wrap|crepe|puffer/, 'pan']
  ];
  function dishIcon(title) {
    const t = norm(title);
    for (let i = 0; i < DISH_RULES.length; i++) { if (DISH_RULES[i][0].test(t)) { return DISH_RULES[i][1]; } }
    return 'pot';
  }

  /* ---------- Wochenzitat: „Du bist genug“ & Selbstmitgefühl ---------- */
  // Zitate kommen aus plan.json (content.quotes) plus eigene Gedanken der Familie (Einstellungen)
  function quotesList() {
    const q = ((state.plan && state.plan.content.quotes) || []).concat(getFamSet().quotes || []);
    return q.length ? q : ['Du bist genug.'];
  }
  function quoteIndex(offset) {
    const d = new Date();
    const n = quotesList().length;
    const base = isoWeekYear(d) * 53 + isoWeek(d) + (offset || 0);
    return ((base % n) + n) % n;
  }
  function currentQuote() { return quotesList()[quoteIndex(state.quoteOffset)]; }
  /* Button-Inhalt: <button> selbst ist in Safari 9 kein Flex-Container, deshalb ein innerer <span class="bi"> */
  function bi(icon, html, cls) {
    return `<span class="bi${cls ? ` ${cls}` : ''}">${icon ? ico(icon) : ''}${html ? `<span>${html}</span>` : ''}</span>`;
  }

  /* ---------- Speicher ---------- */
  const LS = {
    plan: 'kueche.plan.v1',
    archive: 'kueche.archive.v1',
    overrides: 'kueche.overrides.v1',
    favs: 'kueche.favs.v1',
    cooked: 'kueche.cooked.v1',
    progress: 'kueche.progress.v1',
    wake: 'kueche.wake.v1',
    timers: 'kueche.timers.v1',
    shop: 'kueche.shop.v2',       // Einkaufsliste: Tage, Häkchen, Ausgeblendet, Anpassungen, eigene Artikel
    shopOld: 'kueche.shop.v1',
    events: 'kueche.events.v1',   // Kalender-Termine – lokal bzw. über Supabase, nie in plan.json
    calMode: 'kueche.calmode.v1',
    sync: 'kueche.sync.v1',         // { url, key } – nur auf diesem Gerät, nie im Repository
    syncBase: 'kueche.syncbase.v1', // zuletzt abgeglichener Stand (Basis für den Dreiwege-Abgleich)
    plans: 'kueche.plans.v1',       // eigene Wochenplanungen { "2026-W51": { monday: { lunch, dinner } } }
    myRecipes: 'kueche.myrecipes.v1', // importierte / eigene Rezepte
    bookView: 'kueche.bookview.v1',   // Rezeptbuch als Kacheln oder Liste – nur dieses Gerät
    ambient: 'kueche.ambient.v1',    // { auto: 0 | 2 | 5 | 10 } Minuten bis zum Ruhemodus – nur dieses Gerät
    shopStd: 'kueche.shopstd.v1',    // Standard-Einkauf: { add: {id: Vorlage}, del: {id: true} } – Änderungen gegenüber plan.json
    syncLast: 'kueche.synclast.v1',  // Zeitpunkt des letzten erfolgreichen Abgleichs
    archiv: 'kueche.archiv.v1',      // Einkaufs-Archiv: { list: [Einträge], queue: [cid noch nicht hochgeladen] }
    trash: 'kueche.trash.v1',        // Papierkorb: { 'event:id' | 'recipe:id': { kind, item, ts } } – 30 Tage
    famSet: 'kueche.famset.v1'       // Familien-Einstellungen: { weather: {name, lat, lon}, quotes: [...] } – synchronisiert
  };
  const store = {
    get(k, def) {
      try { const v = window.localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
    },
    set(k, v) {
      try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('localStorage nicht verfügbar', e); }
      // Änderungen an Terminen, Einkaufsliste und Plan-Anpassungen automatisch mit Supabase abgleichen
      if (SYNC_WATCH[k] && !syncApplying) { scheduleSync(); }
    },
    remove(k) { try { window.localStorage.removeItem(k); } catch (e) { /* egal */ } }
  };
  var SYNC_WATCH = {};
  var syncApplying = false;
  SYNC_WATCH[LS.events] = true;SYNC_WATCH[LS.shop] = true;SYNC_WATCH[LS.overrides] = true;
  SYNC_WATCH[LS.plans] = true;SYNC_WATCH[LS.myRecipes] = true;SYNC_WATCH[LS.shopStd] = true;
  SYNC_WATCH[LS.favs] = true;SYNC_WATCH[LS.cooked] = true;SYNC_WATCH[LS.trash] = true;SYNC_WATCH[LS.famSet] = true;
  function getFamSet() { const f = store.get(LS.famSet, null); return (f && typeof f === 'object' && !isArray(f)) ? f : {}; }

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function toast(msg, ms) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.classList.remove('show'); }, ms || 3400);
  }

  /* =========================================================
     Zustand & Daten
     ========================================================= */
  var state = {
    plan: null, source: 'none', fetchedAt: null, sig: '', loading: false, loadError: null, lastAttempt: 0,
    archive: {}, recipes: {}, currentIds: {},
    view: 'today', dayIndex: todayIndex(), today: todayISO(),
    filter: 'all', query: '', cookId: null, exportArchive: true,
    quoteOffset: 0, weather: null, weekOffset: 0, planWeekOffset: 0, myIds: {},
    cal: { mode: 'week', anchor: todayISO(), selected: todayISO() }
  };
  function recipeList() { return Object.values(state.recipes); }
  function recipeCount() { return Object.keys(state.recipes).length; }
  function archivedCount() {
    let n = 0;
    Object.keys(state.recipes).forEach(id => { if (!state.currentIds[id]) { n++; } });
    return n;
  }

  function normIngredient(x) {
    let m;
    let a;
    if (typeof x === 'string') {
      m = x.trim().match(/^(\d+(?:[.,]\d+)?)\s*(g|kg|ml|l|EL|TL|Prise|Prisen|Stück|Scheiben?|Dosen?|Bund|Becher|Pck\.?)?\s+(.+)$/i);
      if (m) { return { amount: parseFloat(m[1].replace(',', '.')), unit: m[2] || '', name: m[3], note: '', shop: true, aisle: '' }; }
      return { amount: null, unit: '', name: x.trim(), note: '', shop: true, aisle: '' };
    }
    if (!x || typeof x !== 'object') { return { amount: null, unit: '', name: String(x == null ? '' : x), note: '', shop: true, aisle: '' }; }
    a = (x.amount === '' || x.amount == null) ? null : Number(String(x.amount).replace(',', '.'));
    return {
      amount: (a !== null && isFinite(a)) ? a : null,
      unit: x.unit || '', name: x.name || '', note: x.note || '',
      shop: x.shop !== false, aisle: x.aisle || ''
    };
  }
  function normalizeRecipe(r) {
    if (!r || typeof r !== 'object' || !r.title) { return null; }
    let cat = norm(r.category);
    const out = {};
    let k;
    if (/^(lunch|mittag|schnell)/.test(cat)) { cat = 'mittag'; }
    else if (/^(dinner|abend)/.test(cat)) { cat = 'abend'; }
    else { cat = cat || 'sonstiges'; }
    for (k in r) { if (hasOwn(r, k)) { out[k] = r[k]; } }
    out.id = String(r.id || slug(r.title));
    out.title = String(r.title);
    out.category = cat;
    out.prepTime = Number(r.prepTime) || 0;
    out.servings = Number(String(r.servings == null ? '' : r.servings).replace(',', '.')) || 0;
    out.ingredients = (isArray(r.ingredients) ? r.ingredients : []).map(normIngredient);
    out.steps = (isArray(r.steps) ? r.steps : []).map(s => typeof s === 'string' ? s : ((s && s.text) || '')).filter(Boolean);
    return out;
  }
  function normalizeWeek(wp) {
    const out = {};
    wp = wp || {};
    DAYS.forEach(d => {
      const e = wp[d.key] || wp[d.de] || wp[d.long] || {};
      const l = e.lunch != null ? e.lunch : (e.mittag != null ? e.mittag : null);
      const n = e.dinner != null ? e.dinner : (e.abend != null ? e.abend : null);
      out[d.key] = { lunch: l, dinner: n };
    });
    return out;
  }
  function normalizePlan(raw) {
    if (!raw || typeof raw !== 'object' || isArray(raw)) { throw new Error('Ungültiges Format'); }
    const recipes = (isArray(raw.recipes) ? raw.recipes : []).map(normalizeRecipe).filter(Boolean);
    const weeks = {};
    let weekPlan = null;
    let legacyKey = null;
    if (raw.weeks && typeof raw.weeks === 'object') {
      Object.keys(raw.weeks).forEach(k => { if (/^\d{4}-W\d{1,2}$/.test(k)) { weeks[k.replace(/W(\d)$/, 'W0$1')] = normalizeWeek(raw.weeks[k]); } });
    }
    if (raw.weekPlan) {
      // altes Format: eine Woche – gilt für die Woche von „updated“ (sonst die aktuelle)
      weekPlan = normalizeWeek(raw.weekPlan);
      legacyKey = raw.updated ? weekKeyOf(parseISO(raw.updated)) : currentWeekKey();
      if (!weeks[legacyKey]) { weeks[legacyKey] = weekPlan; }
    }
    return { updated: raw.updated || null, weeks, weekPlan, legacyKey, recipes, shopStandard: parseStdSections(raw.shopStandard), content: normalizeContent(raw.content) };
  }
  function normalizeContent(c) {
    c = (c && typeof c === 'object') ? c : {};
    const out = {};
    out.quotes = isArray(c.quotes) ? c.quotes.filter(q => typeof q === 'string' && q) : [];
    if (c.weather && typeof c.weather.lat === 'number' && typeof c.weather.lon === 'number') { out.weather = { name: String(c.weather.name || ''), lat: c.weather.lat, lon: c.weather.lon }; }
    out.ambientPhotos = isArray(c.ambientPhotos) ? c.ambientPhotos.filter(x => x && x.src) : [];
    out.shopRules = (c.shopRules && typeof c.shopRules === 'object') ? c.shopRules : {};
    const hh = c.household;
    if (hh && Number(hh.portions) > 0) { out.household = { portions: Number(hh.portions), label: String(hh.label || '') }; }
    return out;
  }

  function getMyRecipes() { const m = store.get(LS.myRecipes, {}); return (m && typeof m === 'object' && !isArray(m)) ? m : {}; }
  function rebuildRecipes() {
    const m = {};
    const arch = state.archive || {};
    const mine = getMyRecipes();
    Object.keys(arch).forEach(k => {
      const e = arch[k];
      const r = e && normalizeRecipe(e.recipe);
      if (r) { m[r.id] = r; }
    });
    state.currentIds = {};
    ((state.plan && state.plan.recipes) || []).forEach(r => { m[r.id] = r; state.currentIds[r.id] = true; });
    state.myIds = {};
    Object.keys(mine).forEach(k => { const r = normalizeRecipe(mine[k]); if (r) { m[r.id] = r; state.myIds[r.id] = true; } });
    Object.keys(m).forEach(k => { m[k] = householdScale(m[k]); });
    state.recipes = m;
  }

  /* Haushalt (plan.json content.household): Rezepte für weniger Portionen werden hochgerechnet.
     Es wird immer aufgerundet – Reste fürs Abendessen oder den nächsten Tag sind gewollt. */
  function household() { return (state.plan && state.plan.content && state.plan.content.household) || null; }
  function roundUpAmount(a, unit) {
    const u = String(unit || '').toLowerCase();
    const e = 1e-9;
    if (u === 'g' || u === 'ml') { return a >= 100 ? Math.ceil(a / 10 - e) * 10 : Math.ceil(a / 5 - e) * 5; }
    if (u === 'kg' || u === 'l') { return Math.ceil(a * 10 - e) / 10; }
    if (!u || /st(ü|ue)ck|scheibe|dose|zehe|bund|packung|becher|glas|knolle|kopf/.test(u)) { return Math.max(1, Math.ceil(a - e)); }
    return Math.ceil(a * 2 - e) / 2;   // EL, TL, Schuss …: auf halbe aufrunden
  }
  function householdScale(r) {
    const hh = household();
    if (!hh || !r || !r.servings || r.servings >= hh.portions) { return r; }
    const f = hh.portions / r.servings;
    const out = {};
    let k;
    for (k in r) { if (hasOwn(r, k)) { out[k] = r[k]; } }
    out.ingredients = r.ingredients.map(ing => {
      const c = {};
      let j;
      for (j in ing) { if (hasOwn(ing, j)) { c[j] = ing[j]; } }
      if (ing.amount != null) { c.amount = roundUpAmount(ing.amount * f, ing.unit); }
      return c;
    });
    out.servings = hh.portions;
    out.scaledFrom = r.servings;
    return out;
  }

  function applyPlan(raw, source, fetchedAt) {
    const plan = normalizePlan(raw);
    const sig = hash(JSON.stringify(plan.weekPlan));
    const hadPlan = !!state.plan;

    // Archiv: jedes Rezept, das je in plan.json stand, bleibt erhalten
    const archive = store.get(LS.archive, {}) || {};
    const now = todayISO();
    plan.recipes.forEach(r => {
      const prev = archive[r.id];
      archive[r.id] = { recipe: r, firstSeen: (prev && prev.firstSeen) || now, lastSeen: now };
    });
    store.set(LS.archive, archive);

    // frühere lokale Änderungen der aktuellen Woche in die Wochenplanung übernehmen
    migrateOverrides(plan);

    state.plan = plan; state.sig = sig; state.source = source; state.fetchedAt = fetchedAt;
    const wl0 = weatherLoc(); if (wl0 && `${wl0.lat},${wl0.lon}` !== weatherFor) { setTimeout(loadWeather, 0); }
    state.archive = archive; state.loadError = null;
    rebuildRecipes();
    renderAll();
  }

  /* ---------- Netzwerk: fetch mit Zeitlimit ---------- */
  async function http(url, { method = 'GET', headers = {}, body, timeout = 15000 } = {}) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(url, { method, headers, body, signal: ctl.signal, cache: 'no-store' });
      return { status: res.status, text: await res.text(), headers: res.headers };
    } catch (err) {
      return { status: 0, text: '', headers: new Headers(), error: ctl.signal.aborted ? 'Zeitüberschreitung' : 'Netzwerkfehler' };
    } finally {
      clearTimeout(timer);
    }
  }

  /* plan.json laden – bei Fehlern bleibt der gespeicherte Plan */
  async function loadPlan(opts) {
    const manual = !!(opts && opts.manual);
    if (state.loading) { return; }
    state.loading = true; updateStatusUI();

    function finish() {
      state.loading = false; state.lastAttempt = Date.now();
      updateStatusUI(); renderAll();
      syncNow(); // beim Start und bei „Plan neu laden“ auch den Familien-Stand abgleichen
    }
    function fail(msg, isJson) {
      console.warn('plan.json konnte nicht geladen werden:', msg);
      const cached = store.get(LS.plan, null);
      if (!state.plan && cached && cached.data) {
        try { applyPlan(cached.data, 'cache', cached.fetchedAt); } catch (e) { /* defekter Cache */ }
      }
      if (state.plan) {
        state.source = 'cache';
        if (manual || isJson) {
          toast(isJson ? 'plan.json enthält einen Fehler – gespeicherter Plan wird angezeigt.' : 'Keine Verbindung – gespeicherter Plan wird angezeigt.');
        }
      } else {
        state.loadError = msg;
        if (manual) { toast('plan.json konnte nicht geladen werden.'); }
      }
      finish();
    }

    const res = await http(`./plan.json?t=${Date.now()}`);
    if (res.status < 200 || res.status >= 300) { fail(res.status ? `HTTP ${res.status}` : res.error, false); return; }
    let raw;
    try { raw = JSON.parse(res.text); normalizePlan(raw); }
    catch (e) { fail('JSON-Fehler in plan.json', true); return; }

    if (res.headers.get('X-Kueche-Offline') === '1') {
      // Netz nicht erreichbar – der Service Worker hat die gespeicherte Fassung geliefert
      const cached = store.get(LS.plan, null);
      if (!state.plan) { applyPlan((cached && cached.data) || raw, 'cache', (cached && cached.fetchedAt) || null); }
      state.source = 'cache';
      if (manual) { toast('Keine Verbindung – gespeicherter Plan wird angezeigt.'); }
      finish();
      return;
    }
    const ts = Date.now();
    store.set(LS.plan, { data: raw, fetchedAt: ts });
    applyPlan(raw, 'network', ts);
    if (manual) { toast('Plan neu geladen ✓'); }
    finish();
  }

  /* ---------- Wochen (Schlüssel „2026-W51“) & Pläne ----------
     plan.json liefert den Grundplan (weeks bzw. altes weekPlan),
     eigene Planungen liegen in LS.plans (lokal + Supabase):
     { "2026-W51": { "monday": { "lunch": "rezept-id", "dinner": null } } }       */
  function weekKeyOf(d) { return `${isoWeekYear(d)}-W${pad(isoWeek(d))}`; }
  function currentWeekKey() { return weekKeyOf(new Date()); }
  function mondayOfKey(key) {
    const m = String(key || '').match(/^(\d{4})-W(\d{1,2})$/);
    if (!m) { return mondayOfThisWeek(); }
    const mon = mondayOf(new Date(+m[1], 0, 4));
    mon.setDate(mon.getDate() + (+m[2] - 1) * 7);
    return mon;
  }
  function shiftWeekKey(key, n) { const d = mondayOfKey(key); d.setDate(d.getDate() + 7 * n); return weekKeyOf(d); }
  function weekOffsetOf(key) { return Math.round((mondayOfKey(key) - mondayOfKey(currentWeekKey())) / (7 * 86400000)); }
  function dateOf(key, i) { const d = mondayOfKey(key); d.setDate(d.getDate() + i); return d; }
  function dayIdxOf(d) { return (d.getDay() + 6) % 7; }
  function weekNum(key) { return +String(key).slice(6); }
  function weekRelText(key) {
    const c = currentWeekKey();
    if (key === c) { return 'diese Woche'; }
    if (key === shiftWeekKey(c, 1)) { return 'nächste Woche'; }
    if (key === shiftWeekKey(c, -1)) { return 'letzte Woche'; }
    return '';
  }
  function getPlans() { const p = store.get(LS.plans, {}); return (p && typeof p === 'object' && !isArray(p)) ? p : {}; }
  function fileSlot(key, dayKey, slot) {
    const w = state.plan && state.plan.weeks && state.plan.weeks[key];
    const v = w && w[dayKey] ? w[dayKey][slot] : null;
    return v == null ? null : v;
  }
  function effectiveWeek(key) {
    key = key || currentWeekKey();
    const up = getPlans()[key] || {};
    const inFile = !!(state.plan && state.plan.weeks && state.plan.weeks[key]);
    return DAYS.map((d, i) => {
      const o = up[d.key] || {};
      const out = { changed: {}, date: dateOf(key, i) };
      SLOTS.forEach(s => {
        const k = s[0];
        const base = fileSlot(key, d.key, k);
        const has = hasOwn(o, k);
        out[k] = has ? o[k] : base;
        out.changed[k] = inFile && has && o[k] !== base;
      });
      return out;
    });
  }
  function weekCount(key) {
    const c = { planned: 0, changed: 0 };
    effectiveWeek(key).forEach(w => {
      SLOTS.forEach(s => { if (w[s[0]]) { c.planned++; } if (w.changed[s[0]]) { c.changed++; } });
    });
    return c;
  }
  function setSlot(key, dayKey, slot, id) {
    const all = getPlans();
    const wk = all[key] || {};
    const day = wk[dayKey] || {};
    const base = fileSlot(key, dayKey, slot);
    id = id || null;
    if (id === base) { delete day[slot]; } else { day[slot] = id; }
    if (Object.keys(day).length) { wk[dayKey] = day; } else { delete wk[dayKey]; }
    if (Object.keys(wk).length) { all[key] = wk; } else { delete all[key]; }
    store.set(LS.plans, all);
  }
  function setSlotByDate(iso, slot, id) { const d = parseISO(iso); setSlot(weekKeyOf(d), DAYS[dayIdxOf(d)].key, slot, id); }
  function slotByDate(iso) { const d = parseISO(iso); return effectiveWeek(weekKeyOf(d))[dayIdxOf(d)]; }
  /* frühere „lokale Änderungen“ (nur aktuelle Woche) einmalig in die Wochenplanung übernehmen */
  function migrateOverrides(plan) {
    const ov = store.get(LS.overrides, null);
    if (!plan || !plan.weekPlan || !ov || !ov.days || !Object.keys(ov.days).length) { return; }
    if (ov.sig !== hash(JSON.stringify(plan.weekPlan))) { return; }
    const all = getPlans();
    const wk = all[plan.legacyKey] || {};
    Object.keys(ov.days).forEach(dk => {
      const o = ov.days[dk] || {};
      Object.keys(o).forEach(sl => { if (!wk[dk]) { wk[dk] = {}; } if (!hasOwn(wk[dk], sl)) { wk[dk][sl] = o[sl]; } });
    });
    all[plan.legacyKey] = wk;
    store.set(LS.plans, all);
    store.set(LS.overrides, { sig: null, days: {} });
  }
  function planPositions() {
    const m = {};
    const c = currentWeekKey();
    [c, shiftWeekKey(c, 1)].forEach((key, wi) => {
      effectiveWeek(key).forEach((w, i) => {
        SLOTS.forEach((s, j) => {
          const id = w[s[0]];
          if (!id) { return; }
          if (!m[id]) { m[id] = []; }
          m[id].push({ order: wi * 100 + i * 2 + j, text: `${DAYS[i].short + (wi ? ` ${fmtShort(w.date)}` : '')} ${s[1]}` });
        });
      });
    });
    return m;
  }

  /* ---------- Favoriten & Gekocht ---------- */
  function getFavs() { return store.get(LS.favs, []) || []; }
  function isFav(id) { return getFavs().includes(id); }
  function toggleFav(id) {
    const f = getFavs();
    const on = f.indexOf(id) < 0;
    store.set(LS.favs, on ? f.concat([id]) : f.filter(x => x !== id));
    $$('.fav').forEach(b => {
      if (b.getAttribute('data-id') === id) { setClass(b, 'on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    });
    if (state.filter === 'fav') { renderBook(); }
    toast(on ? 'Zu Favoriten hinzugefügt ★' : 'Aus Favoriten entfernt');
  }
  function cookedDates(id) { const c = store.get(LS.cooked, {}) || {}; return (c[id] || []).slice().sort(); }
  function lastCooked(id) { const a = cookedDates(id); return a.length ? a[a.length - 1] : null; }
  function cookedOn(id, iso) { return cookedDates(id).includes(iso); }
  function catLabel(c) { return c === 'mittag' ? 'Mittag' : c === 'abend' ? 'Abend' : (c.charAt(0).toUpperCase() + c.slice(1)); }
  function catClass(c) { return c === 'mittag' ? 'mittag' : c === 'abend' ? 'abend' : 'other'; }

  /* =========================================================
     Ansicht: Heute & Wochenplan
     ========================================================= */
  function emptyPlanHTML() {
    const loading = state.loading && !state.loadError;
    const text = state.loadError
      ? `Die Datei <code>plan.json</code> konnte nicht geladen werden (${esc(state.loadError)}). Sie muss im selben Ordner wie <code>index.html</code> liegen. Direkt als Datei geöffnet (file://) blockieren manche Browser das Laden – bitte über GitHub Pages öffnen.`
      : (loading ? 'Einen Moment bitte.' : 'Sobald eine <code>plan.json</code> verfügbar ist, erscheint hier der Wochenplan.');
    return `<div class="empty-card"><div class="empty-icon">${ico('calendar')}</div><h2>${loading ? 'Plan wird geladen …' : 'Kein Wochenplan gefunden'}</h2><p>${text}</p>${loading ? '' : `<button class="btn primary xl" data-action="reload">${bi('refresh', 'Erneut versuchen')}</button>`}</div>`;
  }

  function todayWeekKey() { return shiftWeekKey(currentWeekKey(), state.weekOffset || 0); }
  function weekNavHTML(prefix, key, extra) {
    const isNow = key === currentWeekKey();
    const rel = weekRelText(key);
    return `<div class="wk-nav"><button class="icon-btn" data-action="${prefix}-prev" aria-label="Vorherige Woche">${bi('chevL')}</button><span class="wk-label"><b>KW ${weekNum(key)}</b> <span class="wk-range">${weekRangeText(mondayOfKey(key))}</span><span class="wk-range-s">${weekRangeShort(mondayOfKey(key))}</span>${rel ? `<span class="wk-rel"> · ${rel}</span>` : ''}</span><button class="icon-btn" data-action="${prefix}-next" aria-label="Nächste Woche">${bi('chevR')}</button>${!isNow ? `<button class="btn soft small" data-action="${prefix}-now">${bi('', 'Diese Woche')}</button>` : ''}${extra || ''}</div>`;
  }

  function mealHero(slot, id, changed, iso) {
    const label = slot === 'lunch' ? 'Mittagessen' : 'Abendessen';
    const icon = slot === 'lunch' ? ico('sun') : ico('moon');
    const btnClass = slot === 'lunch' ? 'terra' : 'primary';
    const chg = changed ? '<span class="tag">geändert</span>' : '';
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
    return `<button class="wd-meal ${slot}" data-action="${r ? 'cook' : 'pick'}" data-id="${esc(id)}" data-long="1"${pick}>${changed ? '<span class="chg" title="angepasst"></span>' : ''}<span class="wd-slot">${r ? ico(dishIcon(r.title)) : ''}${label}</span><span class="wd-title">${r ? esc(r.title) : 'Rezept fehlt'}</span>${r && r.prepTime ? `<span class="wd-time">${ico('clock')}${r.prepTime} Min.${r.servings ? ` · ${fmtNum(r.servings, '')} Port.` : ''}</span>` : ''}</button>`;
  }

  function planStatusText() {
    if (state.source === 'network') {
      const upd = state.plan && state.plan.updated;
      return `Plan aktuell · geladen um ${fmtTime(state.fetchedAt)} Uhr${upd ? ` · Stand ${fmtShort(upd)}${parseISO(upd).getFullYear()}` : ''}`;
    }
    if (state.source === 'cache') {
      return `Offline – gespeicherter Plan vom ${state.fetchedAt ? `${fmtShort(new Date(state.fetchedAt))} um ${fmtTime(state.fetchedAt)} Uhr` : 'letzten Abruf'}`;
    }
    return '';
  }

  function renderToday() {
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
    const html = `<div class="today-top"><div class="day-panel"><div><div class="dp-eyebrow">${rel ? `<span class="dp-rel">${rel}</span>` : ''}KW ${isoWeek(date)}</div><h1 class="dp-day">${d.long}</h1><div class="dp-date">${fmtLong(date)}</div></div><div class="dp-nav"><button class="dp-arrow" data-action="day-prev" aria-label="Vorheriger Tag">${bi('chevL')}</button><button class="dp-today" data-action="day-today"${iso === today ? ' disabled' : ''}>${bi('', 'Heute')}</button><button class="dp-arrow" data-action="day-next" aria-label="Nächster Tag">${bi('chevR')}</button></div></div>${mealHero('lunch', week[i].lunch, week[i].changed.lunch, iso)}${mealHero('dinner', week[i].dinner, week[i].changed.dinner, iso)}</div><div class="today-row2">${todayEventsHTML()}${quoteCardHTML()}</div>`;
    el.innerHTML = `<div class="dash" id="dash">${html}</div>`;
    fitDashboard();
  }
  // Startseite füllt immer genau den Bildschirm (Tablet quer/hoch); auf dem Handy normal scrollen
  function fitDashboard() {
    const d = state.view === 'today' ? $('#dash') : state.view === 'week' ? $('#wkPage') : null;
    if (!d) { return; }
    if (window.innerWidth <= 700) { d.style.minHeight = ''; return; }
    const top = d.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
    d.style.minHeight = `${Math.max(420, window.innerHeight - top - 18)}px`;
  }

  function renderWeek() {
    const el = $('#view-week');
    if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
    const key = todayWeekKey();
    const week = effectiveWeek(key);
    const today = todayISO();
    const i = state.dayIndex;
    let html = `<div class="section-head wp-head"><h2>Wochenplan</h2>${weekNavHTML('week', key, `<button class="btn soft small" data-action="plan-week" data-week="${key}">${bi('edit', 'Planen')}</button>`)}</div>`;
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
  function renderBook() {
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

  /* =========================================================
     Mengen formatieren
     ========================================================= */
  function fmtNum(x, unit) {
    if (/^(g|kg|ml|l|cl)$/i.test(unit || '')) {
      const v = x >= 100 ? Math.round(x / 5) * 5 : x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
      return String(v).replace('.', ',');
    }
    const whole = Math.floor(x + 1e-9);
    const frac = x - whole;
    const opts = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
    let best = opts[0];
    opts.forEach(o => { if (Math.abs(frac - o[0]) < Math.abs(frac - best[0])) { best = o; } });
    const w = whole + (best[0] === 1 ? 1 : 0);
    const sym = best[0] === 1 ? '' : best[1];
    if (!w && !sym) { return String(Math.round(x * 10) / 10).replace('.', ','); }
    return (w ? String(w) : '') + sym;
  }
  function fmtDec(x) { return String(Math.round(x * 10) / 10).replace('.', ','); }
  function qtyText(ing, f) {
    if (ing.amount == null) { return ing.unit || ''; }
    const n = fmtNum(ing.amount * f, ing.unit);
    return ing.unit ? `${n} ${ing.unit}` : n;
  }
  /* „2 Portionen“, mit Faktor umgerechnet („3 Portionen“) */
  function servingsText(r, f) {
    if (!r || !r.servings) { return ''; }
    const n = r.servings * (f || 1);
    return fmtNum(n, '') + (Math.abs(n - 1) < 1e-9 ? ' Portion' : ' Portionen');
  }
  function fmtFactor(f) { return `${String(f).replace('.', ',')}×`; }
  function shortTitle(t) { return t.length > 26 ? `${t.slice(0, 24).replace(/\s+$/, '')}…` : t; }

  /* =========================================================
     Kochmodus
     ========================================================= */
  const TIME_RE = /(\d+(?:[.,]\d+)?)(?:\s*(?:–|-|bis)\s*(\d+(?:[.,]\d+)?))?\s*(Minuten|Min\.?|Stunden|Stunde|Std\.?)(?![A-Za-zÄÖÜäöüß])/gi;
  function linkTimes(text, r, i) {
    return esc(text).replace(TIME_RE, (m, a, b, u) => {
      let v = parseFloat(a.replace(',', '.'));
      if (/^(std|stunde)/i.test(u)) { v = v * 60; }
      const label = `${shortTitle(r.title)} · Schritt ${i + 1}`;
      return `<button class="time-link" data-action="step-timer" data-min="${v}" data-label="${esc(label)}">${ico('timer')}${m}</button>`;
    });
  }

  function getProgress(id) {
    const all = store.get(LS.progress, {}) || {};
    const p = all[id];
    if (p && p.date === todayISO()) { return p; }
    return { date: todayISO(), ing: [], steps: [], factor: (p && p.factor) || 1 };
  }
  function saveProgress(id, p) {
    const all = store.get(LS.progress, {}) || {};
    const t = todayISO();
    Object.keys(all).forEach(k => { if (!all[k] || all[k].date !== t) { delete all[k]; } });
    all[id] = p;
    store.set(LS.progress, all);
  }
  function cur() { return state.recipes[state.cookId]; }

  function openCook(id) {
    const r = state.recipes[id];
    if (!r) { toast('Rezept nicht gefunden'); return; }
    closeTimerPanel();
    state.cookId = id;
    const fav = isFav(id);
    const el = $('#cook');
    el.innerHTML =
      `<div class="cook-head"><button class="btn back" data-action="cook-close">${bi('chevL', 'Zurück')}</button><div class="cook-title"><div class="eyebrow">${esc(catLabel(r.category))}${r.prepTime ? ` · ${ico('clock')} ${r.prepTime} Min.` : ''}${r.servings ? ` · ${ico('users')} ${servingsText(r)}` : ''}${!state.currentIds[id] ? ' · Archiv' : ''}</div><h2 title="${esc(r.title)}">${esc(r.title)}</h2></div><div class="cook-actions"><button class="fav${fav ? ' on' : ''}" data-action="fav" data-id="${esc(id)}" aria-pressed="${fav}" aria-label="Favorit">${bi('star')}</button><button class="btn soft" data-action="rec-edit" data-id="${esc(id)}"><span class="bi">${ico('edit')}<span class="hide-sm">Bearbeiten</span></span></button><button class="btn soft" data-action="cook-reset"><span class="bi">${ico('undo')}<span class="hide-sm">Zurücksetzen</span></span></button><button class="btn primary" id="cookDoneBtn" data-action="cook-done"></button></div></div><div class="cook-body"><div class="cook-col cook-ing"><div class="col-head"><h3>Zutaten</h3><div class="seg" role="group" aria-label="Portionen">${[1, 1.5, 2].map(f => `<button data-action="factor" data-f="${f}">${fmtFactor(f)}</button>`).join('')}</div></div><div class="factor-note" id="factorNote"></div><ul class="ing-list" id="ingList"></ul><div class="col-foot" id="ingCount"></div></div><div class="cook-col cook-steps"><div class="col-head"><h3>Zubereitung</h3><span class="muted" id="stepCount"></span></div><ol class="step-list" id="stepList"></ol><div id="stepFinish"></div></div></div>`;
    el.hidden = false;
    document.body.classList.add('cook-open');
    renderCookIngredients(); renderCookSteps(); updateCookDone();
    $$('.cook-col', el).forEach(c => { c.scrollTop = 0; });
    if (!(history.state && history.state.cook)) { history.pushState({ cook: true }, ''); }
  }
  function hideCook() {
    state.cookId = null;
    const el = $('#cook');
    el.hidden = true; el.innerHTML = '';
    document.body.classList.remove('cook-open');
  }
  function closeCook() {
    if (history.state && history.state.cook) { history.back(); } else { hideCook(); }
  }

  function renderCookIngredients() {
    const r = cur(); if (!r) { return; }
    const p = getProgress(r.id);
    $('#ingList').innerHTML = r.ingredients.map((ing, i) => {
      const q = qtyText(ing, p.factor);
      const on = p.ing.includes(i);
      return `<li><button class="ing${on ? ' done' : ''}" data-action="ing" data-i="${i}" aria-pressed="${on}"><span class="bi start"><span class="box">${ico('check')}</span><span class="ing-text">${q ? `<span class="qty">${esc(q)}</span>` : ''}${esc(ing.name)}${ing.note ? ` <span class="note">(${esc(ing.note)})</span>` : ''}</span></span></button></li>`;
    }).join('') || '<li class="muted">Keine Zutaten hinterlegt.</li>';
    $$('#cook .seg button').forEach(b => { setClass(b, 'active', +b.getAttribute('data-f') === p.factor); });
    const sv = servingsText(r, p.factor);
    const hhl = r.scaledFrom && household() && household().label;
    $('#factorNote').textContent = sv
      ? `Mengen für ${sv}${p.factor !== 1 ? ` (${fmtFactor(p.factor)})` : (hhl ? ` · ${hhl}` : '')}`
      : (p.factor !== 1 ? `Mengen auf ${fmtFactor(p.factor)} umgerechnet` : '');
    $('#ingCount').textContent = r.ingredients.length ? `${p.ing.length} von ${r.ingredients.length} bereitgelegt` : '';
  }

  function renderCookSteps() {
    const r = cur(); if (!r) { return; }
    const p = getProgress(r.id);
    const first = firstIndex(r.steps, (s, i) => p.steps.indexOf(i) < 0);
    $('#stepList').innerHTML = r.steps.map((s, i) => {
      const on = p.steps.includes(i);
      return `<li class="step${on ? ' done' : ''}${i === first ? ' current' : ''}" data-action="step" data-i="${i}" role="button" tabindex="0" aria-pressed="${on}"><span class="num">${on ? ico('check') : (i + 1)}</span><p>${linkTimes(s, r, i)}</p></li>`;
    }).join('') || '<li class="muted">Keine Schritte hinterlegt.</li>';
    $('#stepCount').textContent = r.steps.length ? `${p.steps.length} von ${r.steps.length} erledigt` : '';
    const all = r.steps.length && p.steps.length >= r.steps.length;
    const cookedToday = cookedOn(r.id, todayISO());
    $('#stepFinish').innerHTML = all
      ? `<div class="finish">${ico('check')} Fertig – guten Appetit!${cookedToday ? '' : `<br><button class="btn primary" data-action="cook-done">${bi('check', 'Als gekocht markieren')}</button>`}</div>`
      : '';
  }

  function updateCookDone() {
    const b = $('#cookDoneBtn');
    if (!b || !state.cookId) { return; }
    const on = cookedOn(state.cookId, todayISO());
    b.className = `btn ${on ? 'cooked' : 'primary'}`;
    b.innerHTML = `<span class="bi">${ico('check')}<span class="hide-sm">${on ? 'Heute gekocht' : 'Gekocht'}</span></span>`;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function toggleInList(list, v) {
    const i = list.indexOf(v);
    if (i >= 0) { list.splice(i, 1); return false; }
    list.push(v); return true;
  }
  function toggleIng(i) {
    const r = cur();
    const p = getProgress(r.id);
    toggleInList(p.ing, i);saveProgress(r.id, p);renderCookIngredients();
  }
  function toggleStep(i) {
    const r = cur();
    const p = getProgress(r.id);
    const added = toggleInList(p.steps, i);
    saveProgress(r.id, p);renderCookSteps();
    if (added) {
      const c = $('#stepList .step.current');
      const col = $('#cook .cook-steps');
      if (c && col && col.scrollHeight > col.clientHeight) {
        const top = c.offsetTop - 70;
        if (top > col.scrollTop + col.clientHeight - c.offsetHeight - 40 || top < col.scrollTop) { col.scrollTop = Math.max(0, top); }
      }
    }
  }
  function setFactor(f) {
    const r = cur();
    const p = getProgress(r.id);
    p.factor = f;saveProgress(r.id, p);renderCookIngredients();
  }
  function resetCook() {
    const r = cur();
    const p = getProgress(r.id);
    p.ing = [];p.steps = [];saveProgress(r.id, p);
    renderCookIngredients();renderCookSteps();toast('Häkchen zurückgesetzt');
  }
  function toggleCooked() {
    const id = state.cookId;if (!id) { return; }
    const all = store.get(LS.cooked, {}) || {};
    const t = todayISO();
    const arr = all[id] || [];
    if (arr.includes(t)) {
      all[id] = arr.filter(x => x !== t);
      toast('Markierung entfernt');
    } else {
      all[id] = arr.concat([t]).slice(-60);
      toast('Als gekocht gespeichert ✓');
      const arch = store.get(LS.archive, {}) || {};
      if (!arch[id]) { arch[id] = { recipe: cur(), firstSeen: t, lastSeen: t }; store.set(LS.archive, arch); state.archive = arch; }
    }
    store.set(LS.cooked, all);
    updateCookDone();renderCookSteps();renderToday();renderBook();
  }

  /* =========================================================
     Einkaufsliste
     ========================================================= */
  const GROUPS = [
    { key: 'obst',   label: 'Obst & Gemüse',      emoji: '🥕' },
    { key: 'kuehl',  label: 'Kühlregal',          emoji: '🧀' },
    { key: 'vorrat', label: 'Vorrat & Sonstiges', emoji: '🥫' }
  ];
  // Für den zusätzlichen Einkauf gibt es außerdem Drogerie & Haushalt
  const ALL_GROUPS = GROUPS.concat([{ key: 'drogerie', label: 'Drogerie & Haushalt', emoji: '🧴' }]);
  function groupOf(key) { for (let i = 0; i < ALL_GROUPS.length; i++) { if (ALL_GROUPS[i].key === key) { return ALL_GROUPS[i]; } } return null; }
  function classifyExtra(name) {
    const k = norm(name);
    const l = learnedCat(k);
    if (l) { return l; }return shopRx('drogerie').test(k) ? 'drogerie' : classify(name, '');
  }

  // Kategorie-Regeln stehen in plan.json (content.shopRules); gelernte Korrekturen der Familie gehen vor
  const shopRxCache = {};

  const NEVER_RX = /(?!)/;
  function shopRx(key) {
    const src = state.plan && state.plan.content.shopRules && state.plan.content.shopRules[key];
    if (!src) { return NEVER_RX; }
    if (!shopRxCache[key] || shopRxCache[key].src !== src) {
      let r = NEVER_RX;
      try { r = new RegExp(src); } catch (e) { r = NEVER_RX; }
      shopRxCache[key] = { src, rx: r };
    }
    return shopRxCache[key].rx;
  }
  function learnedCat(k) { const c = getStdState().cat[k]; return c && groupOf(c) ? c : ''; }
  const RX_LEFTOVER = /(^|[ (])reste?( |$)|aufgehoben|vom vortag|vom (montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)/;
  const NOUNS = [
    ['Banane', 'Bananen'], ['Apfel', 'Äpfel'], ['Ei', 'Eier'], ['Zitrone', 'Zitronen'], ['Limette', 'Limetten'],
    ['Orange', 'Orangen'], ['Karotte', 'Karotten'], ['Möhre', 'Möhren'], ['Fenchelknolle', 'Fenchelknollen'],
    ['Süßkartoffel', 'Süßkartoffeln'], ['Kartoffel', 'Kartoffeln'], ['Lachsfilet', 'Lachsfilets'], ['Zwiebel', 'Zwiebeln'],
    ['Knoblauchzehe', 'Knoblauchzehen'], ['Tomate', 'Tomaten'], ['Gurke', 'Gurken'], ['Birne', 'Birnen'],
    ['Avocado', 'Avocados'], ['Weizentortilla', 'Weizentortillas'], ['Tortilla', 'Tortillas'], ['Paprika', 'Paprika'],
    ['Zucchini', 'Zucchini'], ['Zwieback', 'Zwieback'], ['Brötchen', 'Brötchen'], ['Kiwi', 'Kiwis'], ['Mango', 'Mangos']
  ];
  const ADJ_RX = /^(reife|reifer|reif|große|großer|groß|grosse|kleine|kleiner|klein|zarte|zarter|zart|milde|milder|mild|frische|frischer|frisch)\s+/i;

  function classify(name, aisle) {
    const a = norm(aisle);
    if (/^(obst|gemuse)/.test(a)) { return 'obst'; }
    if (/^kuhl/.test(a)) { return 'kuehl'; }
    if (/^(vorrat|sonst)/.test(a)) { return 'vorrat'; }
    const n = norm(name);
    const l = learnedCat(n);
    if (l && l !== 'drogerie') { return l; }
    if (shopRx('vorratFirst').test(n)) { return 'vorrat'; }
    if (shopRx('kuehl').test(n)) { return 'kuehl'; }
    if (shopRx('obst').test(n)) { return 'obst'; }
    return 'vorrat';
  }
  function isShoppable(ing) {
    if (ing.shop === false) { return false; }
    return !RX_LEFTOVER.test(norm(`${ing.name} ${ing.note || ''}`));
  }
  function canonName(name) {
    let n = String(name || '').replace(/\s+/g, ' ').trim();
    const stripped = n.replace(ADJ_RX, '');
    if (stripped) { n = stripped; }
    const parts = n.split(' ');
    const last = parts.pop();
    const prefix = parts.length ? `${parts.join(' ')} ` : '';
    const ln = norm(last);
    for (let i = 0; i < NOUNS.length; i++) {
      if (norm(NOUNS[i][0]) === ln || norm(NOUNS[i][1]) === ln) {
        return { key: norm(prefix + NOUNS[i][0]), sing: prefix + NOUNS[i][0], plur: prefix + NOUNS[i][1] };
      }
    }
    return { key: norm(n), sing: n, plur: n };
  }
  function canonUnit(u) {
    const n = norm(u).replace(/\.$/, '').trim();
    if (n === 'kg') { return { key: 'g', f: 1000 }; }
    if (n === 'g') { return { key: 'g', f: 1 }; }
    if (n === 'l') { return { key: 'ml', f: 1000 }; }
    if (n === 'cl') { return { key: 'ml', f: 10 }; }
    if (n === 'ml') { return { key: 'ml', f: 1 }; }
    if (n === 'el') { return { key: 'EL', f: 1 }; }
    if (n === 'tl') { return { key: 'TL', f: 1 }; }
    if (/^scheiben?$/.test(n)) { return { key: 'Scheibe', f: 1, plur: 'Scheiben' }; }
    if (/^kleine dosen?$/.test(n)) { return { key: 'kleine Dose', f: 1, plur: 'kleine Dosen' }; }
    if (/^dosen?$/.test(n)) { return { key: 'Dose', f: 1, plur: 'Dosen' }; }
    if (/^prisen?$/.test(n)) { return { key: 'Prise', f: 1, plur: 'Prisen' }; }
    if (/^(stuck|stk)$/.test(n)) { return { key: '', f: 1 }; }
    if (!n) { return { key: '', f: 1 }; }
    return { key: u, f: 1, plur: u };
  }
  function fmtUnitQty(p) {
    const k = p.unit.key;
    const v = p.sum;
    if (k === 'g') { return v >= 1000 ? `${fmtDec(v / 1000)} kg` : `${fmtNum(v, 'g')} g`; }
    if (k === 'ml') { return v >= 1000 ? `${fmtDec(v / 1000)} l` : `${fmtNum(v, 'ml')} ml`; }
    return `${fmtNum(v, '')} ${Math.abs(v - 1) > 1e-9 && p.unit.plur ? p.unit.plur : k}`;
  }

  /* ---------- Zustand der Einkaufsliste (nur localStorage) ----------
     days    : welche Wochentage eingekauft werden (Mo..So)
     checked : im Supermarkt abgehakt          (Schlüssel g:… / c:…)
     hidden  : „Hab ich da“ – ausgeblendet     (wiederherstellbar)
     edits   : angepasste Menge/Name/Kategorie berechneter Zutaten
     custom  : eigene Artikel { id, qty, name, group }                  */
  const SHOP_QUICK = [
    { key: 'all',   label: 'Ganze Woche', days: [0, 1, 2, 3, 4, 5, 6] },
    { key: 'mo-mi', label: 'Mo–Mi',       days: [0, 1, 2] },
    { key: 'do-so', label: 'Do–So',       days: [3, 4, 5, 6] },
    { key: 'rest',  label: 'Ab heute',    days: null }
  ];
  const shopUi = { editKey: null, resetArmed: false, resetTimer: null, hiddenOpen: false, week: null, pane: 'meals', stdEdit: false };

  function weekDates(key, idxs) { return idxs.map(i => isoDate(dateOf(key, i))); }
  function restOfWeekDates() {
    const out = [];
    const key = currentWeekKey();
    for (let i = todayIndex(); i < 7; i++) { out.push(isoDate(dateOf(key, i))); }return out;
  }
  function defaultShop() { return { dates: weekDates(currentWeekKey(), [0, 1, 2, 3, 4, 5, 6]), checked: {}, hidden: {}, edits: {}, custom: [] }; }
  function parseQtyName(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    const m = t.match(/^(\d+(?:[.,]\d+)?\s*(?:x|g|kg|ml|l|stk\.?|stück|pck\.?|päckchen|pakete?|packungen?|flaschen?|dosen?|gläser|glas|becher|bund|beutel|tüten?|rollen?|säcke?|sack|kisten?|netze?|tafeln?|scheiben?)?)\s+(.+)$/i);
    if (m) { return { qty: m[1].replace(/\s+$/, ''), name: m[2] }; }
    return { qty: '', name: t };
  }
  function shopViewWeek() { return shopUi.week || currentWeekKey(); }
  function quickDates(q, key) { return q.key === 'rest' ? restOfWeekDates() : weekDates(key, q.days); }
  function selectedDates(shop) {
    const seen = {};
    const out = [];
    shop.dates.forEach(x => { if (/^\d{4}-\d{2}-\d{2}$/.test(x) && !seen[x]) { seen[x] = 1; out.push(x); } });
    return out.sort();
  }
  function sameDays(a, b) { a = a.slice().sort(); b = b.slice().sort(); return a.length === b.length && a.join(',') === b.join(','); }
  function dayShortOf(iso) { const d = parseISO(iso); return `${DAYS[dayIdxOf(d)].short} ${fmtShort(d)}`; }
  function daysDesc(shop) {
    const sel = selectedDates(shop);
    if (!sel.length) { return 'keine Tage gewählt'; }
    const k0 = weekKeyOf(parseISO(sel[0]));
    if (sameDays(sel, weekDates(k0, [0, 1, 2, 3, 4, 5, 6]))) { return `ganze KW ${weekNum(k0)}`; }
    const parts = [];
    let start = sel[0];
    let prev = sel[0];
    function flush() {
      if (start === prev) { parts.push(dayShortOf(start)); }
      else if (addDaysISO(start, 1) === prev) { parts.push(dayShortOf(start)); parts.push(dayShortOf(prev)); }
      else { parts.push(`${dayShortOf(start)}–${dayShortOf(prev)}`); }
    }
    for (let i = 1; i < sel.length; i++) {
      if (sel[i] === addDaysISO(prev, 1)) { prev = sel[i]; } else { flush(); start = prev = sel[i]; }
    }
    flush();
    return parts.join(', ');
  }

  function getShop() {
    let s = store.get(LS.shop, null);
    let changed = false;
    if (!s || typeof s !== 'object') {
      s = defaultShop(); changed = true;
      // eigene Punkte aus der alten Einkaufsliste übernehmen
      const old = store.get(LS.shopOld, null);
      if (old && isArray(old.custom)) {
        old.custom.forEach(c => {
          if (c && c.text && !c.checked) { const pq = parseQtyName(c.text); s.custom.push({ id: c.id || uid(), qty: pq.qty, name: pq.name, group: c.group || classify(c.text, '') }); }
        });
      }
    }
    if (!isArray(s.dates)) {
      // ältere Version: Wochentage (Mo–So) der aktuellen Woche → konkrete Daten
      const ck = currentWeekKey();
      if (isArray(s.days) && s.days.length === 7) { s.dates = []; s.days.forEach((on, i) => { if (on) { s.dates.push(isoDate(dateOf(ck, i))); } }); }
      else { s.dates = defaultShop().dates; }
      changed = true;
    }
    if (hasOwn(s, 'days') || hasOwn(s, 'sig')) { delete s.days; delete s.sig; changed = true; }
    ['checked', 'hidden', 'edits'].forEach(k => { if (!s[k] || typeof s[k] !== 'object' || isArray(s[k])) { s[k] = {}; } });
    if (!isArray(s.custom)) { s.custom = []; }
    const t = todayISO();
    if (s.dates.length && s.dates.every(x => x < t)) {
      // gewählte Tage liegen alle in der Vergangenheit → neue Einkaufsrunde, offene eigene Artikel bleiben
      const keep = s.custom.filter(c => { const k = `c:${c.id}`; return !s.checked[k] && !s.hidden[k]; });
      try { archiveShop(s, 'neue Runde'); } catch (e) { /* Archiv ist Zugabe – nie den Einkauf blockieren */ }
      s = defaultShop(); s.dates = restOfWeekDates(); s.custom = keep; changed = true;
    }
    if (changed) { store.set(LS.shop, s); }
    return s;
  }
  function saveShop(s) { store.set(LS.shop, s); }
  function itemText(it) { return (it.pre ? `${it.pre} ` : '') + it.name + (it.post ? ` (${it.post})` : ''); }

  function buildShopping(shop) {
    const map = {};
    const order = [];
    function addRecipe(id, use) {
      const r = id && state.recipes[id];
      if (!r) { return; }
      r.ingredients.forEach(ing => {
        if (!isShoppable(ing)) { return; }
        const c = canonName(ing.name);
        if (!c.key) { return; }
        let it = map[c.key];
        if (!it) { it = map[c.key] = { canon: c, group: classify(ing.name, ing.aisle), parts: {}, partOrder: [], uses: [] }; order.push(c.key); }
        const u = canonUnit(ing.unit);
        let p = it.parts[u.key];
        if (!p) { p = it.parts[u.key] = { unit: u, sum: 0, num: false, vague: false }; it.partOrder.push(u.key); }
        if (ing.amount != null) { p.sum += ing.amount * u.f; p.num = true; } else { p.vague = true; }
        if (it.uses.indexOf(use) < 0) { it.uses.push(use); }
      });
    }
    const sel = selectedDates(shop);
    const weeksCache = {};
    const multi = sel.length > 0 && weekKeyOf(parseISO(sel[0])) !== weekKeyOf(parseISO(sel[sel.length - 1]));
    sel.forEach(iso => {
      const d = parseISO(iso);
      const key = weekKeyOf(d);
      const i = dayIdxOf(d);
      const wk = weeksCache[key] || (weeksCache[key] = effectiveWeek(key));
      const pre = `${DAYS[i].short + (multi ? ` ${fmtShort(d)}` : '')} `;
      addRecipe(wk[i].lunch, `${pre}Mittag`);
      addRecipe(wk[i].dinner, `${pre}Abend`);
    });
    const items = order.map(k => {
      const it = map[k];
      const c = it.canon;
      const numParts = [];
      let vague = false;
      it.partOrder.forEach(uk => { const p = it.parts[uk]; if (p.num) { numParts.push(p); } if (p.vague) { vague = true; } });
      let pre = '';
      let post = '';
      let name = c.plur;
      if (numParts.length === 1 && !vague) {
        const p0 = numParts[0];
        if (!p0.unit.key) { pre = fmtNum(p0.sum, ''); name = Math.abs(p0.sum - 1) < 1e-9 ? c.sing : c.plur; }
        else { pre = fmtUnitQty(p0); }
      } else if (numParts.length) {
        post = numParts.map(p => p.unit.key ? fmtUnitQty(p) : `${fmtNum(p.sum, '')} Stk.`).join(' + ') + (vague ? ' + etwas' : '');
      }
      const key = `g:${c.key}`;
      const ed = shop.edits[key];
      const item = { key, custom: false, uses: it.uses, calc: { pre, name, post, group: it.group } };
      if (ed) { item.pre = ed.qty || ''; item.name = ed.name || name; item.post = ''; item.group = ed.group || it.group; item.edited = true; }
      else { item.pre = pre; item.name = name; item.post = post; item.group = it.group; item.edited = false; }
      return item;
    });
    shop.custom.forEach(c => {
      items.push({ key: `c:${c.id}`, id: c.id, custom: true, uses: [], pre: c.qty || '', name: c.name || '', post: '', group: c.group || 'vorrat', edited: false });
    });
    const stdNames = stdNameSet();
    items.forEach(it => {
      it.isStd = it.custom && !!stdNames[norm(it.name)];
      it.text = itemText(it);
      it.sort = norm(it.name);
      it.done = !!shop.checked[it.key];
      it.hidden = !!shop.hidden[it.key];
    });
    return items;
  }
  function byShopSort(a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; }

  function shopItemHTML(it) {
    const key = esc(it.key);
    const pm = it.custom && !it.post ? String(it.name).match(/^(.*?)\s*\((.+)\)\s*$/) : null;
    const label = (it.pre ? `<b>${esc(it.pre)}</b> ` : '') + (pm ? `${esc(pm[1])} <span class="post sub">${esc(pm[2])}</span>` : esc(it.name)) + (it.post ? ` <span class="post">(${esc(it.post)})</span>` : '');
    return `<li><button class="shop-item${it.done ? ' done' : ''}" data-action="shop-check" data-key="${key}" aria-pressed="${it.done}"><span class="bi start"><span class="box">${ico('check')}</span><span class="txt">${label}${it.custom ? `<span class="own">${it.isStd ? 'Standard' : 'zusätzlich'}</span>` : ''}${it.edited ? '<span class="edited">angepasst</span>' : ''}${it.uses.length ? `<span class="uses">${esc(it.uses.join(', '))}</span>` : ''}</span></span></button>${it.custom && !it.isStd ? `<button class="s-tool s-star" data-action="std-remember" data-key="${key}" aria-label="Als Standard merken" title="Als Standard merken">${bi('star')}</button>` : ''}<button class="s-tool" data-action="shop-edit" data-key="${key}" aria-label="Bearbeiten" title="Menge oder Name ändern">${bi('edit')}</button><button class="s-tool s-hide" data-action="shop-hide" data-key="${key}" aria-label="Hab ich da – von der Liste nehmen" title="Hab ich da / Entfernen">${bi('x')}</button></li>`;
  }

  function renderShop() {
    const el = $('#view-shop');
    if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
    const prevInput = $('#shopInput');
    const prevVal = prevInput ? prevInput.value : '';
    const prevGroupEl = $('#shopGroup');
    const prevGroup = prevGroupEl ? prevGroupEl.value : 'auto';
    const shop = getShop();
    const items = buildShopping(shop);
    const visible = items.filter(x => !x.hidden);
    const hiddenItems = items.filter(x => x.hidden).sort(byShopSort);
    const meals = visible.filter(x => !x.custom);
    const extra = visible.filter(x => x.custom);
    function openOf(l) { return l.filter(x => !x.done).length; }
    const mOpen = openOf(meals);
    const xOpen = openOf(extra);
    const done = visible.length - mOpen - xOpen;
    const sel = selectedDates(shop);

    let html = `<div class="card shop-head"><div class="shop-title"><h2>Einkaufsliste</h2><p class="muted"><b>${mOpen + xOpen} offen</b> (${mOpen} für Gerichte, ${xOpen} zusätzlich)${done ? ` · ${done} erledigt` : ''}${hiddenItems.length ? ` · ${hiddenItems.length} ausgeblendet` : ''}</p></div><div class="shop-actions"><button class="btn primary" data-action="shop-copy">${bi('share', 'Für WhatsApp kopieren')}</button><button class="btn ${shopUi.resetArmed ? 'danger confirm' : 'soft'}" data-action="shop-reset">${bi('undo', shopUi.resetArmed ? 'Wirklich zurücksetzen?' : 'Liste zurücksetzen')}</button></div></div>`;

    // Handy & Hochformat: zwei Reiter statt zwei Spalten
    html += `<div class="seg shop-tabs" role="tablist"><button class="${shopUi.pane === 'meals' ? 'active' : ''}" data-action="shop-pane" data-p="meals">Für die Gerichte <span class="st-n">${mOpen}</span></button><button class="${shopUi.pane === 'extra' ? 'active' : ''}" data-action="shop-pane" data-p="extra">Zusätzlich <span class="st-n">${xOpen}</span></button></div>`;

    html += `<div class="shop-split pane-${shopUi.pane}"><div class="shop-col shop-meals">`;
    html += `<h2 class="col-h">${ico('cart')}Für die Gerichte <small>${esc(daysDesc(shop))}</small></h2>`;

    // Tage- & Mahlzeiten-Auswahl (auch über Wochengrenzen)
    const vk = shopViewWeek();

    const vweek = effectiveWeek(vk);
    const tIso = todayISO();
    html += `<div class="card shop-days"><div class="sd-top"><div class="sd-label">Einkaufen für</div>${weekNavHTML('shop-week', vk, '')}</div><div class="sd-wrap"><div class="sd-row">`;
    vweek.forEach((w, i) => {
      const iso = isoDate(w.date);
      const on = sel.includes(iso);
      const n = (w.lunch ? 1 : 0) + (w.dinner ? 1 : 0);
      html += `<button class="sd-day${on ? ' on' : ''}${iso === tIso ? ' today' : ''}${iso < tIso ? ' past' : ''}" data-action="shop-day" data-date="${iso}" aria-pressed="${on}"><b>${DAYS[i].short}</b><span>${fmtShort(w.date)}</span><span>${n ? n + (n > 1 ? ' Gerichte' : ' Gericht') : '–'}</span></button>`;
    });
    html += '</div><div class="sd-quick">';
    SHOP_QUICK.forEach(q => {
      if (q.key === 'rest' && vk !== currentWeekKey()) { return; }
      html += `<button class="chip${sameDays(sel, quickDates(q, vk)) ? ' active' : ''}" data-action="shop-quick" data-q="${q.key}">${bi('', q.label)}</button>`;
    });
    html += '</div></div></div>';

    html += '<div class="shop-groups">';
    GROUPS.forEach(g => {
      const list = meals.filter(x => (groupOf(x.group) && x.group !== 'drogerie' ? x.group : 'vorrat') === g.key);
      list.sort((a, b) => { if (a.done !== b.done) { return a.done ? 1 : -1; } return byShopSort(a, b); });
      html += `<section class="shop-group g-${g.key}"><div class="sg-head"><h3>${g.emoji} ${esc(g.label)}</h3><span class="sg-count">${list.length ? `${openOf(list)} offen` : '–'}</span></div><ul class="shop-list">${list.length ? list.map(shopItemHTML).join('') : `<li class="sg-empty">${sel.length ? 'Nichts nötig.' : 'Wähle oben mindestens einen Tag.'}</li>`}</ul></section>`;
    });
    html += '</div></div>';

    // ---------- rechte Spalte: zusätzlicher Einkauf ----------
    html += `<div class="shop-col shop-extra"><h2 class="col-h">${ico('plus')}Zusätzlich <small>Vorrat, Frühstück, Haushalt</small></h2>`;
    html += `<div class="card add-row"><input id="shopInput" type="text" maxlength="60" placeholder="+ Artikel, z. B. 2 Pakete Kaffee" autocomplete="off"><div class="select-wrap"><select id="shopGroup" aria-label="Kategorie"><option value="auto">Kategorie automatisch</option>${ALL_GROUPS.map(g => `<option value="${g.key}">${esc(g.label)}</option>`).join('')}</select>${ico('chevD')}</div><button class="btn terra" data-action="shop-add">${bi('plus', 'Hinzufügen')}</button></div>`;
    html += '<div class="card extra-list">';
    if (extra.length) {
      ALL_GROUPS.forEach(g => {
        const list = extra.filter(x => (groupOf(x.group) ? x.group : 'vorrat') === g.key);
        if (!list.length) { return; }
        list.sort((a, b) => { if (a.done !== b.done) { return a.done ? 1 : -1; } return byShopSort(a, b); });
        html += `<div class="xg-h g-${g.key}">${g.emoji} ${esc(g.label)}<span>${openOf(list)} offen</span></div><ul class="shop-list">${list.map(shopItemHTML).join('')}</ul>`;
      });
    } else {
      html += '<p class="x-empty">Noch nichts zusätzlich auf der Liste. Tippe unten auf einen Standard-Artikel oder gib oben etwas ein.</p>';
    }
    html += '</div>';
    html += suggestCardHTML(shop) + stdCardHTML(shop);
    html += '</div></div>';

    // Bereits vorhanden / Ausgeblendet
    html += `<div class="card shop-hidden"><button class="sh-toggle${shopUi.hiddenOpen ? ' open' : ''}" data-action="shop-hidden-toggle" aria-expanded="${shopUi.hiddenOpen}"><span class="bi start">${ico('chevD', 'chev')}<span>Bereits vorhanden / Ausgeblendet</span><span class="sh-count">${hiddenItems.length}</span></span></button>`;
    if (shopUi.hiddenOpen) {
      html += hiddenItems.length
        ? `<ul class="sh-list">${hiddenItems.map(it => `<li><button class="sh-item" data-action="shop-restore" data-key="${esc(it.key)}"><span class="bi start"><span class="sh-name">${esc(it.text)}</span><span class="sh-restore">${ico('undo')}Wiederherstellen</span></span></button></li>`).join('')}</ul>`
        : '<p class="sh-empty">Noch nichts ausgeblendet. Tippe bei einer Zutat auf ✕, wenn du sie schon zu Hause hast.</p>';
    }
    html += '</div>';

    el.innerHTML = html;
    if (prevVal) { $('#shopInput').value = prevVal; }
    if (prevGroup) { $('#shopGroup').value = prevGroup; }
  }

  /* ---------- Einkaufs-Archiv: abgeschlossene Listen, nur anhängen ---------- */
  let archFreqCache = null;

  let archPullAt = 0;
  function getArch() {
    let a = store.get(LS.archiv, null);
    if (!a || typeof a !== 'object') { a = {}; }
    if (!isArray(a.list)) { a.list = []; }
    if (!isArray(a.queue)) { a.queue = []; }
    return a;
  }
  function saveArch(a) {
    a.list.sort((x, y) => x.datum < y.datum ? 1 : x.datum > y.datum ? -1 : 0);
    if (a.list.length > 500) { a.list = a.list.slice(0, 500); }
    store.set(LS.archiv, a); archFreqCache = null;
  }
  function archAdd(entries, fromServer) {
    const a = getArch();
    const have = {};
    let n = 0;
    a.list.forEach(e => { have[e.cid] = 1; });
    (entries || []).forEach(e => {
      if (e && e.cid && /^\d{4}-\d{2}-\d{2}$/.test(e.datum || '') && !have[e.cid]) { have[e.cid] = 1; a.list.push(e); if (!fromServer) { a.queue.push(e.cid); } n++; }
    });
    if (n) { saveArch(a); }
    return n;
  }
  function archiveShop(shop, why) {
    const items = buildShopping(shop).filter(it => !it.hidden);
    if (!items.some(it => it.done || it.custom)) { return; }
    archAdd([{ cid: `a${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, datum: todayISO(), quelle: 'app', grund: why, tage: selectedDates(shop),
      artikel: items.map(it => {
        const o = { name: it.name, group: it.group };
        if (it.pre) { o.qty = it.pre; }
        if (it.done) { o.gekauft = true; }
        if (it.custom) { o.extra = true; }
        return o;
      }) }]);
  }
  function archiveSync(cfg, force) {
    const a = getArch();
    if (a.queue.length) {
      const by = {}; a.list.forEach(e => { by[e.cid] = e; });
      const send = a.queue.map(c => by[c]).filter(Boolean).slice(0, 200);
      if (send.length) {
        syncRpc(cfg, 'kueche_archiv_add', { p_entries: send }, (err, status) => {
          if (err || status !== 200) { return; }
          const b = getArch();
          const sent = {};
          send.forEach(e => { sent[e.cid] = 1; });
          b.queue = b.queue.filter(c => !sent[c]);
          saveArch(b);
        });
      } else { a.queue = []; saveArch(a); }
    }
    if (!force && Date.now() - archPullAt < 10 * 60 * 1000) { return; }
    archPullAt = Date.now();
    syncRpc(cfg, 'kueche_archiv_list', { p_limit: 500 }, (err, status, text, list) => {
      if (err || status !== 200 || !isArray(list)) { return; }
      if (archAdd(list, true) && state.view === 'shop') { renderShop(); }
    });
  }
  function archFreq() {
    if (archFreqCache) { return archFreqCache; }
    const m = {};
    getArch().list.forEach(e => {
      const seen = {};
      (e.artikel || []).forEach(x => {
        if (!x || !x.name) { return; }
        const k = norm(x.name);
        if (seen[k]) { return; }
        seen[k] = 1;
        const f = m[k] || (m[k] = { name: x.name, group: x.group, n: 0, last: '' });
        f.n++; if (e.datum > f.last) { f.last = e.datum; }
      });
    });
    archFreqCache = m;
    return m;
  }
  function lastExtraList() {
    const l = getArch().list;
    for (let i = 0; i < l.length; i++) {
      const ex = (l[i].artikel || []).filter(x => x && x.name && x.extra);
      if (ex.length) { return { entry: l[i], items: ex }; }
    }
    return null;
  }
  function suggestCardHTML(shop) {
    const f = archFreq();
    const std = stdNameSet();
    const onList = shopCustomByName(shop);
    let sug = [];
    Object.keys(f).forEach(k => { if (f[k].n >= 2 && !std[k] && !onList[k]) { sug.push(f[k]); } });
    sug.sort((a, b) => b.n - a.n || (a.last < b.last ? 1 : -1));
    sug = sug.slice(0, 8);
    const last = lastExtraList();
    const lastNew = last ? last.items.filter(x => !onList[norm(x.name)]) : [];
    if (!sug.length && !lastNew.length) { return ''; }
    let html = `<div class="card std-card sug-card"><div class="std-head"><div><h3>${ico('refresh')}Aus früheren Einkäufen</h3><p class="muted">Häufig gekauft, aber noch kein Standard.</p></div></div>`;
    if (lastNew.length) {
      html += `<button class="btn soft sug-last" data-action="arch-repeat">${bi('undo', `Zusätzliches vom ${fmtShort(parseISO(last.entry.datum))} übernehmen (${lastNew.length})`)}</button>`;
    }
    if (sug.length) {
      html += `<div class="std-chips">${sug.map(x => `<button class="std-tile" data-action="arch-add" data-k="${esc(norm(x.name))}">${stdTileInner({ name: x.name, qty: `${x.n}× gekauft` }, false)}</button>`).join('')}</div>`;
    }
    return `${html}</div>`;
  }
  function archAddToList(k) {
    const f = archFreq()[k]; if (!f) { return; }
    const s = getShop();
    if (shopCustomByName(s)[k]) { return; }
    s.custom.push({ id: uid(), qty: '', name: f.name, group: groupOf(f.group) ? f.group : classifyExtra(f.name) });
    saveShop(s); renderShop(); toast(`„${f.name}“ auf der Liste ✓`);
  }
  function archRepeat() {
    const last = lastExtraList();if (!last) { return; }
    const s = getShop();
    const on = shopCustomByName(s);
    let n = 0;
    last.items.forEach(x => {
      if (on[norm(x.name)]) { return; }
      const it = { id: uid(), qty: x.qty || '', name: x.name, group: groupOf(x.group) ? x.group : classifyExtra(x.name) };
      s.custom.push(it); on[norm(x.name)] = it; n++;
    });
    saveShop(s);renderShop();toast(`${n} Artikel von der letzten Liste übernommen ✓`);
  }

  /* ---------- Standard-Einkauf: Vorlagen aus plan.json + eigene Änderungen (synchronisiert) ---------- */
  function parseStdSections(raw) {
    // erlaubt: { sections: [ { title, group, note, items: ["Name" | {name, qty}] } ] }  oder  [ {name, qty, group, section} ]
    const out = [];

    const byTitle = {};
    function sec(title, group, note) {
      const k = norm(title);
      if (!byTitle[k]) { byTitle[k] = { title, group, note: note || '', items: [] }; out.push(byTitle[k]); }
      else if (note && !byTitle[k].note) { byTitle[k].note = note; }
      return byTitle[k];
    }
    function item(x, group, section) {
      const o = typeof x === 'string' ? { name: x } : x;
      if (!o || !o.name) { return; }
      const name = String(o.name).trim();
      const g = groupOf(o.group) ? o.group : (group || classifyExtra(name));
      const t = o.section || section || groupOf(g).label;
      sec(t, g).items.push({ id: o.id || slug(name), name, qty: o.qty ? String(o.qty) : '', group: g, section: t });
    }
    if (raw && isArray(raw.sections)) {
      raw.sections.forEach(x => {
        if (!x || !x.title) { return; }
        const g = groupOf(x.group) ? x.group : 'vorrat';
        sec(x.title, g, x.note);
        (isArray(x.items) ? x.items : []).forEach(it => { item(it, g, x.title); });
      });
    } else if (isArray(raw)) {
      raw.forEach(it => { item(it, null, null); });
    }
    return out;
  }
  function getStdState() {
    let v = store.get(LS.shopStd, null);
    if (!v || typeof v !== 'object') { v = {}; }
    if (!v.add || typeof v.add !== 'object' || isArray(v.add)) { v.add = {}; }
    if (!v.del || typeof v.del !== 'object' || isArray(v.del)) { v.del = {}; }
    if (!v.cat || typeof v.cat !== 'object' || isArray(v.cat)) { v.cat = {}; }
    return v;
  }
  function stdSections() {
    const st = getStdState();
    const base = (state.plan && state.plan.shopStandard) || [];
    const out = [];
    const byTitle = {};
    const seen = {};
    base.forEach(sx => {
      const c = { title: sx.title, group: sx.group, note: sx.note, items: [] };
      sx.items.forEach(it => { if (!st.del[it.id] && !seen[it.id]) { seen[it.id] = 1; c.items.push(it); } });
      out.push(c); byTitle[norm(sx.title)] = c;
    });
    Object.keys(st.add).forEach(id => {
      const it = st.add[id];
      if (!it || !it.name || st.del[id] || seen[id]) { return; }
      seen[id] = 1;
      const g = groupOf(it.group) ? it.group : 'vorrat';
      const t = it.section || groupOf(g).label;
      let c = byTitle[norm(t)];
      if (!c) { c = byTitle[norm(t)] = { title: t, group: g, note: '', items: [] }; out.push(c); }
      c.items.push({ id, name: it.name, qty: it.qty || '', group: g, section: t });
    });
    return out.filter(c => c.items.length);
  }
  function stdFind(id) {
    const list = stdSections();
    for (let i = 0; i < list.length; i++) { for (let j = 0; j < list[i].items.length; j++) { if (list[i].items[j].id === id) { return list[i].items[j]; } } }
    return null;
  }
  function stdNameSet() { const m = {}; stdSections().forEach(c => { c.items.forEach(it => { m[norm(it.name)] = it.id; }); }); return m; }
  function shopCustomByName(shop) {
    const m = {};
    shop.custom.forEach(c => { if (!shop.hidden[`c:${c.id}`]) { m[norm(c.name)] = c; } });
    return m;
  }
  function stdCardHTML(shop) {
    const secs = stdSections();
    const onList = shopCustomByName(shop);
    const st = getStdState();
    const delN = Object.keys(st.del).length;
    let html = `<div class="card std-card${shopUi.stdEdit ? ' editing' : ''}"><div class="std-head"><div><h3>${ico('star')}Standard-Einkauf</h3><p class="muted">${shopUi.stdEdit ? 'Tippe auf ✕, um einen Artikel aus den Standards zu entfernen.' : 'Ein Tipp setzt den Artikel auf die Liste, noch ein Tipp nimmt ihn wieder runter.'}</p></div><button class="btn small ${shopUi.stdEdit ? 'primary' : 'soft'}" data-action="std-edit">${bi(shopUi.stdEdit ? 'check' : 'edit', shopUi.stdEdit ? 'Fertig' : 'Bearbeiten')}</button></div>`;
    if (!secs.length) {
      html += '<p class="x-empty">Noch keine Standard-Artikel. Tippe in der Liste oben auf ☆ bei einem Artikel, um ihn als Standard zu merken.</p>';
    }
    secs.forEach(c => {
      html += `<div class="std-sec"><div class="std-title">${esc(c.title)}${c.note ? ` <span class="std-note">${esc(c.note)}</span>` : ''}</div><div class="std-chips">`;
      c.items.forEach(it => {
        const on = !!onList[norm(it.name)];
        html += shopUi.stdEdit
          ? `<button class="std-tile del" data-action="std-del" data-id="${esc(it.id)}">${stdTileInner(it, false, true)}</button>`
          : `<button class="std-tile${on ? ' on' : ''}" data-action="std-toggle" data-id="${esc(it.id)}" aria-pressed="${on}">${stdTileInner(it, on)}</button>`;
      });
      html += '</div></div>';
    });
    if (shopUi.stdEdit && delN) {
      html += `<button class="btn soft small std-restore" data-action="std-restore">${bi('undo', `${delN} entfernte${delN > 1 ? '' : 'n'} Standard${delN > 1 ? 's' : ''} wiederherstellen`)}</button>`;
    }
    return `${html}</div>`;
  }
  // Kachel: Hauptname groß, Klammer-Zusatz klein darunter
  function stdTileInner(it, on, del) {
    const m = String(it.name).match(/^(.*?)\s*\((.+)\)\s*$/);
    const main = m ? m[1] : it.name;
    let sub = m ? m[2] : '';
    if (it.qty) { sub = it.qty + (sub ? ` · ${sub}` : ''); }
    return `<span class="st-ic">${ico(del ? 'x' : on ? 'check' : 'plus')}</span><span class="st-tx"><b>${esc(main)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>`;
  }
  function stdToggle(id) {
    const it = stdFind(id);if (!it) { return; }
    const s = getShop();
    const on = shopCustomByName(s)[norm(it.name)];
    if (on) {
      s.custom = s.custom.filter(c => c.id !== on.id);
      delete s.checked[`c:${on.id}`]; delete s.hidden[`c:${on.id}`];
      toast(`„${it.name}“ von der Liste genommen`);
    } else {
      s.custom.push({ id: uid(), qty: it.qty || '', name: it.name, group: it.group });
      toast(`„${it.name}“ auf der Liste ✓`);
    }
    saveShop(s);renderShop();
  }
  function stdDel(id) {
    const st = getStdState();
    const it = stdFind(id);
    st.del[id] = true;delete st.add[id];
    store.set(LS.shopStd, st);renderShop();
    if (it) { toast(`„${it.name}“ aus den Standards entfernt`); }
  }
  function stdRestore() {
    const st = getStdState(); st.del = {}; store.set(LS.shopStd, st); renderShop(); toast('Standards wiederhergestellt');
  }
  function stdRemember(key) {
    const it = findShopItem(key);if (!it || !it.custom) { return; }
    const st = getStdState();
    const id = slug(it.name);
    const g = groupOf(it.group) ? it.group : 'vorrat';
    if (!id) { return; }
    delete st.del[id];
    st.add[id] = { name: it.name, qty: '', group: g, section: groupOf(g).label };
    store.set(LS.shopStd, st);renderShop();
    toast(`„${it.name}“ als Standard gemerkt ★`);
  }
  function stdAddMany(list) {
    // aus dem Import: [{name, qty, group, section}]
    const st = getStdState();

    let n = 0;
    list.forEach(c => { c.items.forEach(it => { delete st.del[it.id]; st.add[it.id] = { name: it.name, qty: it.qty || '', group: it.group, section: it.section }; n++; }); });
    if (n) { store.set(LS.shopStd, st); }
    return n;
  }
  function stdExport() {
    const secs = stdSections();
    return secs.length ? { sections: secs.map(c => {
      const o = { title: c.title, group: c.group };
      if (c.note) { o.note = c.note; }
      o.items = c.items.map(it => it.qty ? { name: it.name, qty: it.qty } : it.name);
      return o;
    }) } : null;
  }

  function shopText() {
    const shop = getShop();
    const items = buildShopping(shop);
    const lines = [`🛒 *Einkaufsliste* – ${daysDesc(shop)}`];
    let count = 0;
    ALL_GROUPS.forEach(g => {
      const list = items.filter(x => x.group === g.key && !x.done && !x.hidden).sort(byShopSort);
      if (!list.length) { return; }
      lines.push('');
      lines.push(`${g.emoji} *${g.label}*`);
      list.forEach(x => { lines.push(`• ${x.text}`); count++; });
    });
    return count ? lines.join('\n') : '';
  }
  function findShopItem(key) {
    const items = buildShopping(getShop());
    for (let i = 0; i < items.length; i++) { if (items[i].key === key) { return items[i]; } }
    return null;
  }

  function shopCheck(key) {
    const s = getShop();
    if (s.checked[key]) { delete s.checked[key]; } else { s.checked[key] = true; }
    saveShop(s); renderShop();
  }
  function shopHide(key) {
    const it = findShopItem(key);
    const s = getShop();
    s.hidden[key] = true;delete s.checked[key];
    saveShop(s);renderShop();
    toast(`„${it ? it.name : 'Artikel'}“ ausgeblendet – unten unter „Bereits vorhanden“ wiederherstellbar`);
  }
  function shopRestore(key) {
    const it = findShopItem(key);
    const s = getShop();
    delete s.hidden[key];
    saveShop(s);renderShop();
    toast(`„${it ? it.name : 'Artikel'}“ ist wieder auf der Liste`);
  }
  function shopDay(iso) {
    const s = getShop();
    const i = s.dates.indexOf(iso);
    if (i >= 0) { s.dates.splice(i, 1); } else { s.dates.push(iso); }
    saveShop(s);renderShop();
  }
  function shopQuick(qkey) {
    const s = getShop();
    let q = null;
    SHOP_QUICK.forEach(x => { if (x.key === qkey) { q = x; } });
    if (!q) { return; }
    s.dates = quickDates(q, shopViewWeek());
    saveShop(s);renderShop();
  }
  function shopAdd() {
    const input = $('#shopInput');
    const text = input ? input.value.trim() : '';
    if (!text) { toast('Bitte zuerst einen Artikel eingeben.'); if (input) { input.focus(); } return; }
    const g = $('#shopGroup') ? $('#shopGroup').value : 'auto';
    const pq = parseQtyName(text);
    const s = getShop();
    s.custom.push({ id: uid(), qty: pq.qty, name: pq.name, group: g === 'auto' ? classifyExtra(pq.name) : g });
    saveShop(s);
    input.value = '';
    renderShop();
    toast(`„${text}“ hinzugefügt`);
  }
  function shopReset() {
    if (!shopUi.resetArmed) {
      shopUi.resetArmed = true; renderShop();
      clearTimeout(shopUi.resetTimer);
      shopUi.resetTimer = setTimeout(() => { shopUi.resetArmed = false; if (state.view === 'shop') { renderShop(); } }, 4000);
      return;
    }
    clearTimeout(shopUi.resetTimer); shopUi.resetArmed = false;
    try { archiveShop(getShop(), 'zurückgesetzt'); } catch (e) { /* egal */ }
    saveShop(defaultShop());
    shopUi.hiddenOpen = false;
    renderShop();
    toast('Liste zurückgesetzt und im Archiv gespeichert – bereit für die nächste Woche');
  }
  function shopCopy() {
    const text = shopText();
    if (!text) { toast('Nichts mehr offen – alles erledigt oder ausgeblendet 🎉'); return; }
    copyText(text, 'Einkaufsliste kopiert – jetzt in WhatsApp einfügen ✓', 'Einkaufsliste kopieren');
  }

  /* ---------- Artikel bearbeiten (Menge/Einheit, Name, Kategorie) ---------- */
  function openShopEdit(key) {
    const it = findShopItem(key);
    if (!it) { toast('Artikel nicht gefunden'); return; }
    shopUi.editKey = key;
    $('#seQty').value = it.pre || it.post || '';
    $('#seName').value = it.name;
    $('#seGroup').innerHTML = ALL_GROUPS.map(g => `<option value="${g.key}"${g.key === it.group ? ' selected' : ''}>${esc(g.label)}</option>`).join('');
    $('#seCalc').textContent = it.custom
      ? 'Eigener Artikel'
      : `Aus dem Wochenplan berechnet: ${itemText(it.calc)}${it.uses.length ? ` (${it.uses.join(', ')})` : ''}`;
    $('#seRestoreWrap').style.display = (!it.custom && it.edited) ? '' : 'none';
    $('#shopModal').hidden = false;
  }
  function closeShopEdit() {
    $('#shopModal').hidden = true; shopUi.editKey = null;
    try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ }
  }
  function saveShopEdit() {
    const key = shopUi.editKey;if (!key) { return; }
    const qty = $('#seQty').value.replace(/\s+/g, ' ').trim();
    const name = $('#seName').value.replace(/\s+/g, ' ').trim();
    const group = $('#seGroup').value;
    if (!name) { toast('Bitte einen Namen eingeben.'); try { $('#seName').focus(); } catch (e) { /* egal */ } return; }
    const s = getShop();
    const before = findShopItem(key);
    if (before && before.group !== group && groupOf(group)) {
      // Kategorie korrigiert → für dieses Wort merken (alle Geräte)
      const st = getStdState(); st.cat[norm(name)] = group; store.set(LS.shopStd, st);
    }
    if (key.indexOf('c:') === 0) {
      const id = key.slice(2);
      s.custom.forEach(c => { if (c.id === id) { c.qty = qty; c.name = name; c.group = group; } });
    } else {
      const it = findShopItem(key);
      const calcQty = it ? (it.calc.pre || it.calc.post) : '';
      if (it && qty === calcQty && name === it.calc.name && group === it.calc.group) { delete s.edits[key]; }
      else { s.edits[key] = { qty, name, group }; }
    }
    saveShop(s);closeShopEdit();renderShop();
    toast('Gespeichert ✓');
  }
  function restoreShopEdit() {
    const key = shopUi.editKey; if (!key) { return; }
    const s = getShop(); delete s.edits[key];
    saveShop(s); closeShopEdit(); renderShop();
    toast('Wieder wie berechnet');
  }

  /* ---------- Kopieren: Zwischenablage, sonst Fenster zum Markieren ---------- */
  async function copyText(text, okMsg, title) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch (e) {
      showCopyModal(title, text, 'Automatisches Kopieren geht hier nicht. Tippe auf „Alles markieren“ und danach im Menü auf „Kopieren“.');
    }
  }
  function showCopyModal(title, text, hint) {
    $('#modalTitle').textContent = title;
    $('#modalHint').textContent = hint || '';
    $('#modalText').value = text;
    $('#modal').hidden = false;
  }
  function modalSelect() {
    const ta = $('#modalText');
    ta.focus();
    try { ta.setSelectionRange(0, ta.value.length); } catch (e) { ta.select(); }
    navigator.clipboard.writeText(ta.value).then(() => toast('Kopiert ✓'), () => { /* markiert – Kopieren übers Menü */ });
  }
  function closeModal() { $('#modal').hidden = true; }

  /* =========================================================
     Ansicht: Wochenplan bearbeiten + Export
     ========================================================= */
  function byTitle(a, b) { return a.title < b.title ? -1 : a.title > b.title ? 1 : 0; }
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
  function exportText() { return JSON.stringify(buildExport(), null, 2); }
  function updateExportPreview() { const ta = $('#exportText'); if (ta) { ta.value = exportText(); } }

  /* =========================================================
     Wochen planen: Planen-Tab, Rezeptauswahl, Einplanen, Import/Export
     ========================================================= */
  const planUi = { armed: null, armTimer: null, delArmed: null, delTimer: null };
  function planWeekKey() { return shiftWeekKey(currentWeekKey(), state.planWeekOffset || 0); }
  function armPlan(what) {
    planUi.armed = what; clearTimeout(planUi.armTimer);
    planUi.armTimer = setTimeout(() => { planUi.armed = null; if (state.view === 'edit') { renderEdit(); } }, 4000);
    renderEdit();
  }
  function planCopyPrev(key, direct) {
    if (!direct && weekCount(key).planned && planUi.armed !== 'copy') { armPlan('copy'); return; }
    planUi.armed = null;
    const prev = effectiveWeek(shiftWeekKey(key, -1));
    let n = 0;
    prev.forEach(w => { if (w.lunch) { n++; } if (w.dinner) { n++; } });
    if (!n) { toast('Die Vorwoche ist leer – nichts zu übernehmen.'); renderAll(); return; }
    DAYS.forEach((d, i) => { SLOTS.forEach(s => { setSlot(key, d.key, s[0], prev[i][s[0]]); }); });
    renderAll();
    toast(`${n} Gerichte aus der Vorwoche übernommen`);
  }
  function planClear(key) {
    if (planUi.armed !== 'clear') { armPlan('clear'); return; }
    planUi.armed = null;
    DAYS.forEach(d => { SLOTS.forEach(s => { setSlot(key, d.key, s[0], null); }); });
    renderAll(); toast(`KW ${weekNum(key)} geleert`);
  }
  function planRevert(key) {
    const all = getPlans(); delete all[key]; store.set(LS.plans, all);
    renderAll(); toast(`KW ${weekNum(key)} wieder wie in plan.json`);
  }
  function planSuggest(key) {
    const week = effectiveWeek(key);
    const used = {};
    const prevUsed = {};
    let list = recipeList();
    let n = 0;
    week.forEach(w => { if (w.lunch) { used[w.lunch] = 1; } if (w.dinner) { used[w.dinner] = 1; } });
    effectiveWeek(shiftWeekKey(key, -1)).forEach(w => { if (w.lunch) { prevUsed[w.lunch] = 1; } if (w.dinner) { prevUsed[w.dinner] = 1; } });
    // Rezepte, die nur Reste verwerten, nicht zufällig einplanen
    list = list.filter(r => !r.ingredients.some(g => RX_LEFTOVER.test(norm(`${g.name} ${g.note || ''}`))));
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
        used[r.id] = 1;setSlot(key, d.key, s[0], r.id);n++;
      });
    });
    renderAll();
    toast(n ? `${n} freie Mahlzeiten mit Vorschlägen gefüllt – antippen zum Ändern` : 'Alle Mahlzeiten sind schon geplant.');
  }

  function planCellHTML(key, i, slot, id, changed) {
    const iso = isoDate(dateOf(key, i));
    const r = id && state.recipes[id];
    return `<button class="plan-cell ${slot}${id ? '' : ' empty'}" data-action="pick" data-date="${iso}" data-slot="${slot}" data-label="${slot === 'lunch' ? 'Mittag' : 'Abend'}"><span class="bi start"><span class="pc-dish">${ico(r ? dishIcon(r.title) : 'plus')}</span><span class="pc-text"><b>${r ? esc(r.title) : (id ? 'Rezept fehlt' : 'Gericht wählen')}</b>${r ? `<small>${[r.prepTime ? `${r.prepTime} Min.` : '', servingsText(r)].filter(Boolean).join(' · ')}</small>` : ''}</span></span>${changed ? '<span class="chg" title="angepasst"></span>' : ''}</button>`;
  }

  function renderEdit() {
    const el = $('#view-edit');
    if (!state.plan && !recipeCount()) { el.innerHTML = emptyPlanHTML(); return; }
    const key = planWeekKey();
    const week = effectiveWeek(key);
    const today = todayISO();
    const cnt = weekCount(key);
    const hasFileWeek = !!(state.plan && state.plan.weeks && state.plan.weeks[key]);
    let rows = `<div class="pg-row pg-head"><div class="pg-day"></div><div class="pg-h">${ico('sun')}Mittag</div><div class="pg-h">${ico('moon')}Abend</div></div>`;
    week.forEach((w, i) => {
      const iso = isoDate(w.date);
      rows += `<div class="pg-row${iso === today ? ' is-today' : ''}${iso < today ? ' is-past' : ''}"><div class="pg-day"><b>${DAYS[i].long}</b><small>${fmtShort(w.date)}${iso === today ? ' · heute' : ''}</small></div>${planCellHTML(key, i, 'lunch', w.lunch, w.changed.lunch)}${planCellHTML(key, i, 'dinner', w.dinner, w.changed.dinner)}</div>`;
    });
    el.innerHTML =
      `<div class="edit-layout"><div class="edit-main"><div class="card plan-head"><div class="ph-title"><h2>Wochen planen</h2><p class="muted">${cnt.planned} von 14 Mahlzeiten geplant${cnt.changed && hasFileWeek ? ` · ${cnt.changed} angepasst gegenüber plan.json` : ''}</p></div>${weekNavHTML('plan-w', key, '')}<div class="plan-tools"><button class="btn ${planUi.armed === 'copy' ? 'danger confirm' : 'soft'}" data-action="plan-copy" data-week="${key}">${bi('copy', planUi.armed === 'copy' ? 'Plan wirklich überschreiben?' : 'Vorwoche übernehmen')}</button><button class="btn soft" data-action="plan-suggest" data-week="${key}">${bi('star', 'Vorschlag füllen')}</button><button class="btn ${planUi.armed === 'clear' ? 'danger confirm' : 'soft'}" data-action="plan-clear" data-week="${key}">${bi('trash', planUi.armed === 'clear' ? 'Wirklich leeren?' : 'Woche leeren')}</button>${cnt.changed && hasFileWeek ? `<button class="btn soft" data-action="plan-revert" data-week="${key}">${bi('undo', 'Wie in plan.json')}</button>` : ''}</div></div><div class="card plan-grid">${rows}</div><p class="plan-status">Tippe auf eine Mahlzeit, um ein Gericht auszuwählen. Geplante Wochen werden auf allen Geräten abgeglichen. Rezepte und Pläne importieren oder sichern: ⚙ Einstellungen → Import &amp; Export.</p></div></div>`;
  }



  /* ---------- Import & Export (eigenes Fenster, aus den Einstellungen) ---------- */
  function renderIO() {
    const prevImp = $('#impText');
    const impVal = prevImp ? prevImp.value : '';
    const key = planWeekKey();
    const mine = getMyRecipes();
    const mineIds = Object.keys(mine).sort((a, b) => (mine[a].title || '') < (mine[b].title || '') ? -1 : 1);
    const arch = archivedCount();
    $('#ioBody').innerHTML =
      `<div class="io-cols"><div class="card import-card"><h2>Importieren</h2><p class="muted">Neue Rezepte und Wochenpläne als JSON einfügen oder als Datei wählen – im Format von <code>plan.json</code> (<code>recipes</code>, <code>weeks</code> oder <code>weekPlan</code>). Ein <code>weekPlan</code> ohne Woche landet in KW ${weekNum(key)}. Einkauf: <code>shopCustom</code> setzt Artikel direkt auf die Liste, <code>shopStandard</code> ergänzt den Standard-Einkauf.</p><textarea id="impText" spellcheck="false" placeholder='{ "recipes": [ … ], "weeks": { "2026-W51": { "monday": { "lunch": "…", "dinner": "…" } } } }'></textarea><div class="btn-row"><button class="btn primary" data-action="import-run">${bi('download', 'Importieren')}</button><label class="btn soft file-btn">${bi('copy', 'Datei wählen')}<input type="file" id="impFile" accept=".json,application/json,text/plain"></label></div>${mineIds.length ? `<div class="my-recipes"><h3>Eigene / importierte Rezepte (${mineIds.length})</h3><ul>${mineIds.map(id => {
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
  function openIO() {
    if (!$('#syncModal').hidden) { closeSyncSettings(); }
    closeTimerPanel();
    renderIO();
    $('#ioModal').hidden = false;
    $('#ioModal .modal-card').scrollTop = 0;
  }
  function closeIO() { $('#ioModal').hidden = true; try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ } }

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
  function openRecEditor(id) {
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
  function closeRecEditor() { $('#recModal').hidden = true; clearTimeout(recUi.timer); recUi.armed = false; }
  function saveRecEditor() {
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
    const mine = getMyRecipes(); mine[id] = cleanRecipe(r); mine[id].edited = todayISO();
    store.set(LS.myRecipes, mine); rebuildRecipes();
    closeRecEditor(); renderAll();
    if (state.cookId === id) { openCook(id); }
    toast(`„${title}“ gespeichert ✓`);
  }
  function deleteRecEditor() {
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
  function getTrash() {
    const t = store.get(LS.trash, null);
    const out = {};
    const cut = Date.now() - TRASH_DAYS * 864e5;
    if (!t || typeof t !== 'object' || isArray(t)) { return out; }
    Object.keys(t).forEach(k => { if (t[k] && t[k].ts > cut && t[k].item) { out[k] = t[k]; } });
    return out;
  }
  function trashPut(kind, item) {
    if (!item || !item.id) { return; }
    const t = getTrash(); t[`${kind}:${item.id}`] = { kind, item, ts: Date.now() };
    store.set(LS.trash, t);
  }
  function trashRestore(k) {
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
  const histUi = { mode: 'hist', list: null, loading: false, err: '', armed: null, armTimer: null };
  function openHist(mode) {
    if (!$('#syncModal').hidden) { closeSyncSettings(); }
    histUi.mode = mode; histUi.armed = null; histUi.err = '';
    $('#histModal').hidden = false;
    if (mode === 'hist') { loadHist(); } else { renderHist(); }
  }
  function closeHist() { $('#histModal').hidden = true; }
  function loadHist() {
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
  function renderHist() {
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
  function restoreSnapshot(id) {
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
  function downloadBackup() {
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
  function importData(text) {
    let raw;
    try { raw = JSON.parse(String(text || '').replace(/^﻿/, '')); }
    catch (e) { toast('Das ist kein gültiges JSON – bitte prüfen.', 5000); return false; }
    if (raw && raw.kind === 'kueche-backup') { return restoreBackup(raw); }
    if (isArray(raw)) { raw = { recipes: raw }; }
    else if (raw && raw.title && (raw.ingredients || raw.steps)) { raw = { recipes: [raw] }; }
    if (!raw || typeof raw !== 'object') { toast('Unbekanntes Format.'); return false; }
    const recs = (isArray(raw.recipes) ? raw.recipes : []).map(normalizeRecipe).filter(Boolean);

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
    recs.forEach(r => { mine[r.id] = cleanRecipe(r); });
    if (recs.length) { store.set(LS.myRecipes, mine); rebuildRecipes(); }
    const weeks = {};
    if (raw.weeks && typeof raw.weeks === 'object') {
      Object.keys(raw.weeks).forEach(k => { if (/^\d{4}-W\d{1,2}$/.test(k)) { weeks[k.replace(/W(\d)$/, 'W0$1')] = normalizeWeek(raw.weeks[k]); } });
    }
    if (raw.weekPlan && !Object.keys(weeks).length) { weeks[planWeekKey()] = normalizeWeek(raw.weekPlan); }
    const missing = {};
    let wkCount = 0;
    Object.keys(weeks).forEach(k => {
      wkCount++;
      DAYS.forEach(d => {
        SLOTS.forEach(s => {
          const id = weeks[k][d.key][s[0]];
          if (id && !state.recipes[id]) { missing[id] = 1; }
          setSlot(k, d.key, s[0], id || null);
        });
      });
    });
    if (!recs.length && !wkCount && !custN && !stdN && !archN) { toast(isArray(raw.shopCustom) || raw.shopStandard || isArray(raw.shopArchive) ? 'Alles schon vorhanden – nichts Neues importiert.' : 'Keine Rezepte, Wochen oder Einkaufsartikel im JSON gefunden.', 5000); return false; }
    renderAll();
    const miss = Object.keys(missing).length;
    const parts = [];
    if (recs.length) { parts.push(`${recs.length} Rezept${recs.length > 1 ? 'e' : ''}`); }
    if (wkCount) { parts.push(`${wkCount} Woche${wkCount > 1 ? 'n' : ''}`); }
    if (custN) { parts.push(`${custN} Artikel auf die Einkaufsliste`); }
    if (stdN) { parts.push(`${stdN} Standard-Artikel`); }
    if (archN) { parts.push(`${archN} Einkaufslisten ins Archiv`); }
    toast(`${parts.join(', ')} importiert ✓${miss ? ` – ${miss} Rezept-ID(s) fehlen noch` : ''}`, 6000);
    return true;
  }
  function deleteMyRecipe(id) {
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
  const pickUi = { date: null, slot: null, filter: 'slot', query: '' };
  function openPicker(iso, slot) {
    if (!iso || !slot) { return; }
    pickUi.date = iso; pickUi.slot = slot; pickUi.filter = 'slot'; pickUi.query = '';
    const d = parseISO(iso);
    $('#pkSearch').value = '';
    $('#pkHead').textContent = `${slot === 'lunch' ? 'Mittagessen' : 'Abendessen'} wählen`;
    $('#pkSub').textContent = `${fmtDayLong(d)} · KW ${isoWeek(d)}`;
    closeTimerPanel();
    renderPicker();
    $('#pickModal').hidden = false;
    $('#pkList').scrollTop = 0;
  }
  function closePicker() { $('#pickModal').hidden = true; try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ } }
  function renderPicker() {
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
    if (curId) { html += `<button class="pk-item pk-none" data-action="pick-set" data-id="">${bi('x', 'Nichts planen')}</button>`; }
    if (cur.changed[slot]) {
      const br = base && state.recipes[base];
      html += `<button class="pk-item pk-revert" data-action="pick-revert">${bi('undo', `Wie in plan.json: ${esc(br ? br.title : 'nichts geplant')}`)}</button>`;
    }
    html += list.map(r => {
      const meta = [catLabel(r.category), r.prepTime ? `${r.prepTime} Min.` : '', servingsText(r), favs.includes(r.id) ? '★ Favorit' : '', state.myIds[r.id] ? 'eigenes' : (!state.currentIds[r.id] ? 'Archiv' : '')].filter(Boolean).join(' · ');
      return `<button class="pk-item${r.id === curId ? ' on' : ''}" data-action="pick-set" data-id="${esc(r.id)}"><span class="bi start"><span class="rc-dish ${catClass(r.category)}">${ico(dishIcon(r.title))}</span><span class="pk-text"><b>${esc(r.title)}</b><small>${esc(meta)}</small></span>${r.id === curId ? ico('check') : ''}</span></button>`;
    }).join('');
    if (!list.length) { html += `<p class="ev-empty">Keine passenden Rezepte${pickUi.filter !== 'all' && !words.length ? ' – tippe auf „Alle“.' : '.'}</p>`; }
    $('#pkList').innerHTML = html;
  }
  function pickSet(id) {
    const iso = pickUi.date;
    const slot = pickUi.slot;
    const d = parseISO(iso);
    const r = id && state.recipes[id];
    setSlotByDate(iso, slot, id || null);
    closePicker();renderAll();
    toast(`${DAYS[dayIdxOf(d)].short} ${fmtShort(d)} ${slot === 'lunch' ? 'Mittag' : 'Abend'}: ${r ? r.title : 'nichts geplant'}`);
  }
  function pickRevert() {
    const d = parseISO(pickUi.date);
    const key = weekKeyOf(d);
    const dk = DAYS[dayIdxOf(d)].key;
    setSlot(key, dk, pickUi.slot, fileSlot(key, dk, pickUi.slot));
    closePicker();renderAll();toast('Wieder wie in plan.json');
  }

  /* ---------- Aus dem Rezeptbuch einplanen ---------- */
  const schedUi = { id: null, slot: 'dinner', offset: 0 };
  function openSched(id) {
    const r = state.recipes[id];
    if (!r) { return; }
    schedUi.id = id; schedUi.slot = r.category === 'mittag' ? 'lunch' : 'dinner'; schedUi.offset = 0;
    $('#scRecipe').innerHTML = `<span class="rc-dish ${catClass(r.category)}">${ico(dishIcon(r.title))}</span><span>${esc(r.title)}</span>`;
    closeTimerPanel();
    renderSched();
    $('#schedModal').hidden = false;
  }
  function closeSched() { $('#schedModal').hidden = true; }
  function renderSched() {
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
  function schedSet(iso) {
    const r = state.recipes[schedUi.id];
    const d = parseISO(iso);
    const slot = schedUi.slot;
    setSlotByDate(iso, slot, schedUi.id);
    closeSched();renderAll();
    toast(`„${r ? r.title : ''}“ eingeplant: ${DAYS[dayIdxOf(d)].short} ${fmtShort(d)} ${slot === 'lunch' ? 'Mittag' : 'Abend'}`);
  }

  function downloadExport() {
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

  /* =========================================================
     Brücke zur iOS-App (nur wenn die Seite in der App-Hülle „Küchenplan“ läuft)
     ---------------------------------------------------------
     Die App stellt window.webkit.messageHandlers.kueche bereit und übernimmt:
     Timer-Alarm bei gesperrtem Gerät, Display an, Haptik, Dateien teilen.
     ========================================================= */
  var nativeBridge = (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.kueche) || null;
  function nativePost(msg) { if (!nativeBridge) { return; } try { nativeBridge.postMessage(msg); } catch (e) { /* egal */ } }
  if (nativeBridge) { document.documentElement.className += ' native-app'; }

  /* =========================================================
     Küchen-Timer
     ========================================================= */
  let timers = (store.get(LS.timers, []) || []).filter(t => t && !t.done);
  let audioCtx = null;
  let audioUnlocked = false;
  function saveTimers() { store.set(LS.timers, timers); postTimersNative(); }
  // die App plant für jeden laufenden Timer eine Mitteilung – klingelt auch bei gesperrtem Gerät
  function postTimersNative() {
    if (!nativeBridge) { return; }
    nativePost({ type: 'timers', list: timers.filter(t => !t.paused && !t.done).map(t => ({
      id: t.id,
      label: t.label,
      endAt: t.endAt
    })) });
  }
  function remOf(t) { return t.paused ? t.remaining : Math.max(0, t.endAt - Date.now()); }
  function fmtDur(ms) {
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
  }
  function findTimer(id) { for (let i = 0; i < timers.length; i++) { if (timers[i].id === id) { return timers[i]; } } return null; }

  /* iOS/Safari: Web Audio muss in einem Tipp-Ereignis entsperrt werden */
  function ensureAudio() {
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
  function beep() {
    if (!audioCtx) { return; }
    const t0 = audioCtx.currentTime;
    [[0, 880], [0.22, 880], [0.44, 1320]].forEach(b => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      const d = b[0];
      o.type = 'triangle';o.frequency.value = b[1];
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.9, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.19);
      o.connect(g);g.connect(audioCtx.destination);
      if (o.start) { o.start(t0 + d); o.stop(t0 + d + 0.21); } else { o.noteOn(t0 + d); o.noteOff(t0 + d + 0.21); }
    });
  }

  function addTimer(min, label, silent) {
    ensureAudio();
    if (!(min > 0)) { toast('Bitte eine gültige Minutenzahl eingeben.'); return; }
    const ms = Math.round(min * 60000);
    const t = { id: uid(), label: label || (`Timer ${String(min).replace('.', ',')} Min.`), total: ms, endAt: Date.now() + ms, remaining: ms, paused: false, done: false };
    timers.push(t); saveTimers(); renderTimerList(); updateTimerDisplays();
    if (!silent) { toast(`⏱ ${t.label} – läuft (${fmtDur(ms)})`); }
  }
  function timerAction(id, kind) {
    const t = findTimer(id); if (!t) { return; }
    if (kind === 'add') { if (t.paused) { t.remaining += 60000; } else { t.endAt += 60000; } t.total += 60000; }
    if (kind === 'toggle') {
      if (t.paused) { t.endAt = Date.now() + t.remaining; t.paused = false; }
      else { t.remaining = Math.max(0, t.endAt - Date.now()); t.paused = true; }
    }
    if (kind === 'cancel') { timers = timers.filter(x => x.id !== id); }
    saveTimers(); renderTimerList(); updateTimerDisplays();
  }
  function renderTimerList() {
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
  function tickTimers() {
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
  function openTimerPanel() { $('#timerPanel').hidden = false; $('#timerScrim').hidden = false; renderTimerList(); ensureAudio(); }
  function closeTimerPanel() { $('#timerPanel').hidden = true; $('#timerScrim').hidden = true; }

  /* ---------- Alarm ---------- */
  let alarms = [];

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
  function dismissAlarm(snooze) {
    if (snooze) { alarms.forEach(t => { addTimer(1, t.label, true); }); }
    alarms = []; stopAlarmSound(); renderAlarm();
    if (snooze) { toast('Timer um 1 Minute verlängert'); }
  }

  /* =========================================================
     Display wach halten & Vollbild
     ========================================================= */
  let wakeWanted = !!store.get(LS.wake, !!nativeBridge);

  let wakeLock = null;
  let wakeBusy = false;
  function acquireWake(cb) {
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
  function toggleWake() {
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
  function updateWakeUI() {
    const bs = $$('#wakeSeg button');
    for (let i = 0; i < bs.length; i++) { setClass(bs[i], 'active', (bs[i].getAttribute('data-on') === '1') === wakeWanted); }
    $('#wakeNote').textContent = nativeBridge ? (wakeWanted ? 'An – der Bildschirm geht nicht aus, solange die App offen ist.' : 'Aus – der Bildschirm geht nach der Zeit des Geräts aus.') : !navigator.wakeLock
      ? 'Auf diesem Gerät nicht verfügbar. Tipp fürs iPad: Einstellungen → Allgemein → Automatische Sperre → „Nie“.'
      : wakeWanted ? (wakeLock ? 'An – der Bildschirm geht nicht aus, solange die App offen ist.' : 'An – wird wieder aktiv, sobald die App im Vordergrund ist.') : 'Aus – der Bildschirm geht nach der Zeit des Geräts aus.';
  }
  const docEl = document.documentElement;
  const fsRequest = docEl.requestFullscreen || docEl.webkitRequestFullscreen || null;
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function toggleFullscreen() {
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
  function updateFsUI() { const s = $('#fsIcon'); if (s) { s.innerHTML = ico(fsElement() ? 'shrink' : 'expand'); } }

  /* =========================================================
     Service Worker (Offline-Start)
     ========================================================= */
  const swSupported = !!navigator.serviceWorker;
  const swAllowed = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  function swStatusText() {
    if (!swSupported) { return 'von diesem Browser nicht unterstützt – der gespeicherte Plan wird genutzt, solange die Seite geöffnet ist'; }
    if (!swAllowed) { return 'nur über HTTPS (z. B. GitHub Pages) möglich'; }
    return navigator.serviceWorker.controller ? 'aktiv – die App startet auch ohne WLAN' : 'wird eingerichtet …';
  }
  // Start geglückt: dem Service Worker melden, damit er diese Fassung als „letzte gute“ aufhebt
  function bootOk() {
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
  function registerSW() {
    if (!swSupported || !swAllowed) { return; }
    try {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(null, err => {
        console.warn('Service Worker konnte nicht registriert werden:', err);
      });
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (state.view === 'edit') { renderEdit(); } });
    } catch (e) { /* ignorieren */ }
  }

  /* =========================================================
     Kalender – Termine liegen nur im localStorage (nie in plan.json)
     ========================================================= */
  const EV_COLORS = [
    { key: '',      label: 'Keine Farbe', cls: 'sw-none' },
    { key: 'sage',  label: 'Salbeigrün',  cls: 'sw-sage' },
    { key: 'terra', label: 'Terrakotta',  cls: 'sw-terra' },
    { key: 'gold',  label: 'Gold',        cls: 'sw-gold' },
    { key: 'blue',  label: 'Taubenblau',  cls: 'sw-blue' }
  ];
  const MONTH_WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const evEdit = { id: null, color: '', delArmed: false, delTimer: null };

  function getEvents() {
    const e = store.get(LS.events, []);
    return isArray(e) ? e.filter(x => x && x.id && x.date) : [];
  }
  function saveEvents(list) { store.set(LS.events, list); }
  function findEvent(id) { const l = getEvents(); for (let i = 0; i < l.length; i++) { if (l[i].id === id) { return l[i]; } } return null; }
  function evCompare(a, b) {
    if (a.date !== b.date) { return a.date < b.date ? -1 : 1; }
    const ta = a.time || '';
    const tb = b.time || '';
    if (ta !== tb) { if (!ta) { return -1; } if (!tb) { return 1; } return ta < tb ? -1 : 1; }
    return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
  }
  function eventsOn(iso) { return getEvents().filter(e => e.date === iso).sort(evCompare); }
  function colorCls(c) { return c ? ` c-${c}` : ''; }
  /* „10:00–11:30“ bzw. „10:00“ (nur Beginn) bzw. '' (ganztägig) */
  function evTimeText(e) { return e.time ? (e.endTime ? `${e.time}–${e.endTime}` : e.time) : ''; }
  function dayLabel(iso) {
    const t = todayISO();
    const rel = iso === t ? 'Heute' : iso === addDaysISO(t, 1) ? 'Morgen' : iso === addDaysISO(t, -1) ? 'Gestern' : '';
    const txt = fmtDayLong(parseISO(iso));
    return rel ? `${rel} · ${txt}` : txt;
  }

  function evRowHTML(e) {
    return `<div class="ev-row${e.done ? ' done' : ''}"><button class="ev-check" data-action="ev-toggle" data-id="${esc(e.id)}" aria-pressed="${!!e.done}" aria-label="${e.done ? 'Wieder öffnen' : 'Abhaken'}"><span class="bi"><span class="box">${ico('check')}</span></span></button><button class="ev-open${colorCls(e.color)}" data-action="ev-edit" data-id="${esc(e.id)}">${e.time ? `<span class="ev-time">${esc(evTimeText(e))}</span>` : '<span class="ev-time allday">ganztägig</span>'}<span class="ev-title">${esc(e.title)}</span></button></div>`;
  }
  function todayEventsHTML() {
    const t = todayISO();
    const evs = eventsOn(t);
    return `<div class="card today-events"><div class="box-head"><h2>${ico('calendarDays')}Heutige Termine</h2><button class="btn soft small" data-action="ev-new" data-date="${t}">${bi('plus', 'Termin')}</button></div>${evs.length ? evs.map(evRowHTML).join('') : '<p class="ev-empty">Heute stehen keine Termine an.</p>'}</div>`;
  }
  function quoteCardHTML() {
    const x = xmasInfo();
    const main = `<div class="q-label">Gedanke der Woche · KW ${isoWeek(new Date())}</div><div class="q-text">${esc(currentQuote())}</div><div class="q-nav"><button class="icon-btn" data-action="quote-prev" aria-label="Vorheriges Zitat">${bi('chevL')}</button><button class="icon-btn" data-action="quote-next" aria-label="Nächstes Zitat">${bi('chevR')}</button></div>`;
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
  function weekRangeShort(mon) {
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return `${mon.getDate()}.${mon.getMonth() === sun.getMonth() ? '' : `${mon.getMonth() + 1}.`}–${sun.getDate()}.${sun.getMonth() + 1}.`;
  }

  function weekRangeText(mon) {
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    if (mon.getMonth() === sun.getMonth()) { return `${mon.getDate()}.–${sun.getDate()}. ${MONTHS[sun.getMonth()]} ${sun.getFullYear()}`; }
    if (mon.getFullYear() === sun.getFullYear()) { return `${mon.getDate()}. ${MONTHS_SHORT[mon.getMonth()]} – ${sun.getDate()}. ${MONTHS_SHORT[sun.getMonth()]} ${sun.getFullYear()}`; }
    return `${mon.getDate()}. ${MONTHS_SHORT[mon.getMonth()]} ${mon.getFullYear()} – ${sun.getDate()}. ${MONTHS_SHORT[sun.getMonth()]} ${sun.getFullYear()}`;
  }

  function renderCal() {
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
        body += `<div class="cal-day${iso === today ? ' is-today' : ''}${iso < today ? ' is-past' : ''}"><div class="cd-head"><span class="cd-name">${MONTH_WD[i]}</span><span class="cd-date">${fmtShort(iso)}</span>${iso === today ? '<span class="wd-today">Heute</span>' : ''}</div><div class="cd-list">${evs.length ? evs.map(chipEvHTML).join('') : '<div class="cd-none">–</div>'}</div><button class="cd-add" data-action="ev-new" data-date="${iso}" aria-label="Termin am ${fmtShort(iso)} hinzufügen">${bi('plus')}</button></div>`;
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
        body += `<button class="cm-cell${out ? ' out' : ''}${ciso === today ? ' today' : ''}${ciso === c.selected ? ' sel' : ''}" data-action="cal-select" data-date="${ciso}"><span class="cm-num">${cursor.getDate()}</span>${cevs.slice(0, 3).map(e => `<span class="cm-ev${e.done ? ' done' : ''}"><span class="dot${colorCls(e.color)}"></span>${e.time ? `${esc(evTimeText(e))} ` : ''}${esc(e.title)}</span>`).join('')}${cevs.length > 3 ? `<span class="cm-more">+${cevs.length - 3} weitere</span>` : ''}</button>`;
        cursor.setDate(cursor.getDate() + 1);
        if (cursor.getDay() === 1) { body += '</div>'; }
      }
      body += '</div>';
      const sevs = eventsOn(c.selected);
      body += `<div class="card agenda"><div class="box-head"><h2>${esc(dayLabel(c.selected))}</h2><button class="btn terra small" data-action="ev-new" data-date="${c.selected}">${bi('plus', 'Termin')}</button></div>${sevs.length ? sevs.map(evRowHTML).join('') : '<p class="ev-empty">Keine Termine an diesem Tag.</p>'}</div>`;
    }
    el.innerHTML =
      `<div class="card cal-head"><button class="btn terra xl" data-action="ev-new" data-date="${newDate}">${bi('plus', 'Termin')}</button><div class="cal-title"><h2>${esc(title)}</h2><p class="muted">${esc(sub)}</p></div><div class="cal-nav"><button class="icon-btn" data-action="cal-prev" aria-label="Zurück">${bi('chevL')}</button><button class="btn soft" data-action="cal-today">${bi('', 'Heute')}</button><button class="icon-btn" data-action="cal-next" aria-label="Weiter">${bi('chevR')}</button></div><div class="seg" role="group" aria-label="Ansicht"><button data-action="cal-mode" data-mode="week" class="${c.mode === 'week' ? 'active' : ''}">Woche</button><button data-action="cal-mode" data-mode="month" class="${c.mode === 'month' ? 'active' : ''}">Monat</button></div></div>${body}`;
  }
  function calShift(dir) {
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
  function calToday() { state.cal.anchor = todayISO(); state.cal.selected = todayISO(); renderCal(); }
  function calMode(mode) {
    const c = state.cal;
    c.mode = mode === 'month' ? 'month' : 'week';
    store.set(LS.calMode, c.mode);
    if (c.mode === 'month') {
      const t = todayISO();
      c.selected = (t.slice(0, 7) === c.anchor.slice(0, 7)) ? t : (c.selected.slice(0, 7) === c.anchor.slice(0, 7) ? c.selected : c.anchor);
    }
    renderCal();
  }
  function calSelect(iso) {
    const c = state.cal;
    c.selected = iso;
    if (iso.slice(0, 7) !== c.anchor.slice(0, 7)) { c.anchor = iso; }
    renderCal();
  }
  function renderEventsEverywhere() { renderToday(); renderCal(); if (ambientOn) { renderAmbient(); } }

  /* ---------- Termin-Editor ---------- */
  function renderSwatches() {
    $('#evSwatches').innerHTML = EV_COLORS.map(c => {
      const on = evEdit.color === c.key;
      return `<button class="swatch ${c.cls}${on ? ' on' : ''}" data-action="ev-color" data-color="${c.key}" aria-pressed="${on}" aria-label="${c.label}" title="${c.label}">${on ? bi('check') : ''}</button>`;
    }).join('');
  }
  function disarmDelete() {
    evEdit.delArmed = false; clearTimeout(evEdit.delTimer);
    const b = $('#evDeleteBtn'); b.className = 'btn danger'; b.innerHTML = bi('trash', 'Löschen');
  }
  function openEventEditor(id, dateIso) {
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
  function closeEventEditor() {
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
  function saveEventFromEditor() {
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
  function toggleEventDone(id) {
    const list = getEvents();
    let now = false;
    list.forEach(e => { if (e.id === id) { e.done = !e.done; now = e.done; } });
    saveEvents(list);
    renderEventsEverywhere();
    return now;
  }
  function deleteEventFromEditor() {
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

  /* =========================================================
     Wetter (Open-Meteo, Ort aus plan.json oder Einstellungen) – offline einfach ausgeblendet
     ========================================================= */
  // Ort: Familien-Einstellung, sonst plan.json (content.weather)
  function weatherLoc() {
    const w = getFamSet().weather || (state.plan && state.plan.content.weather) || null;
    return w && typeof w.lat === 'number' && typeof w.lon === 'number' ? w : null;
  }
  var weatherFor = '';
  function weatherInfo(code, isDay) {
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
  async function loadWeather() {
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

  /* =========================================================
     Geräte-Sync über Supabase (optional)
     ---------------------------------------------------------
     • URL & Key werden nur im localStorage dieses Geräts gespeichert.
     • Abgeglichen werden: Kalender-Termine, Einkaufsliste, lokale Plan-Änderungen.
     • Zugriff nur über Datenbank-Funktionen (rpc/kueche_get, rpc/kueche_put …)
       mit dem geheimen Familien-Schlüssel; bis zum Umzug gilt die alte ID „familie“.
     • Dreiwege-Abgleich (Basis = letzter gemeinsamer Stand): Änderungen
       verschiedener Geräte an verschiedenen Einträgen gehen nicht verloren.
     • Ohne Netz bleibt alles lokal gespeichert und wird später nachgeholt.
     ========================================================= */
  const LEGACY_FAM = 'familie';

  const FAM_RX = /^[A-Za-z0-9_-]{24,64}$/;
  // Supabase-Schlüssel (sb_…, eyJ…) sind keine Familien-Schlüssel – sonst landet ein Gerät allein in einer eigenen Zeile
  function famOk(f) { return FAM_RX.test(f || '') && !/^(sb_|eyJ)/.test(f); }
  var sync = { busy: false, again: false, timer: null, status: 'off', msg: '', lastOk: +(store.get(LS.syncLast, 0) || 0), offArmed: false, offTimer: null };
  function famOf(cfg) { return cfg && cfg.fam && famOk(cfg.fam) ? cfg.fam : LEGACY_FAM; }
  function syncRpc(cfg, fn, args, cb) {
    args = args || {};
    if (!hasOwn(args, 'p_fam') && fn !== 'kueche_claim') { args.p_fam = famOf(cfg); }
    syncRequest(cfg, 'POST', `/rest/v1/rpc/${fn}`, JSON.stringify(args), (err, status, text) => {
      let val = null;
      if (!err && status === 200) { try { val = JSON.parse(text); } catch (e) { cb('Antwort unlesbar', 500, text, null); return; } }
      cb(err, status, text, val);
    });
  }
  function syncErrCode(text) { try { return JSON.parse(text).message || ''; } catch (e) { return ''; } }

  function getSyncCfg() {
    const c = store.get(LS.sync, null);
    return (c && c.url && c.key) ? c : null;
  }
  function normSyncUrl(u) {
    u = String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '').replace(/\/+$/, '');
    if (/^https:\/\/[^\s\/]+$/.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(u)) { return u; }
    return '';
  }
  function keyIsSecret(k) {
    if (/^sb_secret_/.test(k)) { return true; }
    if (/^eyJ/.test(k)) {
      try {
        let p = k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        while (p.length % 4) { p += '='; }
        return /"role"\s*:\s*"service_role"/.test(window.atob(p));
      } catch (e) { return false; }
    }
    return false;
  }
  function deviceName() {
    const ua = navigator.userAgent || '';
    if (/iPad|Macintosh/.test(ua) && 'ontouchend' in document) { return 'iPad'; }
    if (/iPhone/.test(ua)) { return 'iPhone'; }
    if (/Android/.test(ua)) { return /Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet'; }
    return 'Browser';
  }

  /* ---------- Zustand ↔ flache Einträge (Basis für den Abgleich) ---------- */
  function syncCollect() {
    return { events: store.get(LS.events, []), shop: store.get(LS.shop, null), overrides: store.get(LS.overrides, null), plans: getPlans(), myRecipes: getMyRecipes(), shopStd: getStdState(), favs: getFavs(), cooked: store.get(LS.cooked, {}) || {}, trash: getTrash(), famSet: getFamSet() };
  }
  function flattenSync(d) {
    const f = {};
    if (!d || typeof d !== 'object') { return f; }
    (isArray(d.events) ? d.events : []).forEach(e => { if (e && e.id) { f[`ev:${e.id}`] = JSON.stringify(e); } });
    const ov = d.overrides;
    if (ov && typeof ov === 'object') {
      if (ov.sig != null) { f['ov:sig'] = JSON.stringify(ov.sig); }
      const days = (ov.days && typeof ov.days === 'object') ? ov.days : {};
      Object.keys(days).forEach(dk => {
        const o = days[dk] || {};
        Object.keys(o).forEach(sl => { f[`ov:d:${dk}:${sl}`] = JSON.stringify(o[sl]); });
      });
    }
    const sh = d.shop;
    if (sh && typeof sh === 'object') {
      if (sh.sig != null) { f['sh:sig'] = JSON.stringify(sh.sig); }
      if (isArray(sh.days)) { f['sh:days'] = JSON.stringify(sh.days); }
      if (isArray(sh.dates)) { f['sh:dates'] = JSON.stringify(sh.dates); }
      ['checked', 'hidden', 'edits'].forEach(m => {
        const mm = (sh[m] && typeof sh[m] === 'object') ? sh[m] : {};
        Object.keys(mm).forEach(k => { f[`sh:${m}:${k}`] = JSON.stringify(mm[k]); });
      });
      (isArray(sh.custom) ? sh.custom : []).forEach(c => { if (c && c.id) { f[`sh:custom:${c.id}`] = JSON.stringify(c); } });
    }
    const pl = (d.plans && typeof d.plans === 'object') ? d.plans : {};
    Object.keys(pl).forEach(wk => {
      const w = pl[wk] || {};
      Object.keys(w).forEach(dk => {
        const o = w[dk] || {};
        Object.keys(o).forEach(sl => { f[`pl:${wk}:${dk}:${sl}`] = JSON.stringify(o[sl]); });
      });
    });
    const mr = (d.myRecipes && typeof d.myRecipes === 'object') ? d.myRecipes : {};
    Object.keys(mr).forEach(id => { if (mr[id]) { f[`rc:${id}`] = JSON.stringify(mr[id]); } });
    const sd = (d.shopStd && typeof d.shopStd === 'object') ? d.shopStd : {};
    ['add', 'del', 'cat'].forEach(m => {
      const mm = (sd[m] && typeof sd[m] === 'object') ? sd[m] : {};
      Object.keys(mm).forEach(k => { if (mm[k]) { f[`sd:${m}:${k}`] = JSON.stringify(mm[k]); } });
    });
    (isArray(d.favs) ? d.favs : []).forEach(id => { if (id) { f[`fv:${id}`] = 'true'; } });
    const ck = (d.cooked && typeof d.cooked === 'object') ? d.cooked : {};
    Object.keys(ck).forEach(id => { if (isArray(ck[id]) && ck[id].length) { f[`ck:${id}`] = JSON.stringify(ck[id]); } });
    const tr = (d.trash && typeof d.trash === 'object') ? d.trash : {};
    Object.keys(tr).forEach(k => { if (tr[k]) { f[`tr:${k}`] = JSON.stringify(tr[k]); } });
    const fs = (d.famSet && typeof d.famSet === 'object') ? d.famSet : {};
    Object.keys(fs).forEach(k => { if (fs[k] != null) { f[`st:${k}`] = JSON.stringify(fs[k]); } });
    return f;
  }
  function unflattenSync(f) {
    const d = { events: [], overrides: { sig: null, days: {} }, shop: null, plans: {}, myRecipes: {}, shopStd: { add: {}, del: {}, cat: {} }, favs: [], cooked: {}, trash: {}, famSet: {} };
    const shop = { checked: {}, hidden: {}, edits: {}, custom: [] };
    let hasShop = false;
    Object.keys(f).sort().forEach(k => {
      let v;
      let m;
      try { v = JSON.parse(f[k]); } catch (e) { return; }
      if (k.indexOf('ev:') === 0) { d.events.push(v); }
      else if (k === 'ov:sig') { d.overrides.sig = v; }
      else if ((m = k.match(/^ov:d:([^:]+):(.+)$/))) { if (!d.overrides.days[m[1]]) { d.overrides.days[m[1]] = {}; } d.overrides.days[m[1]][m[2]] = v; }
      else if (k === 'sh:sig') { shop.sig = v; hasShop = true; }
      else if (k === 'sh:days') { shop.days = v; hasShop = true; }
      else if (k === 'sh:dates') { shop.dates = v; hasShop = true; }
      else if ((m = k.match(/^pl:([^:]+):([^:]+):(.+)$/))) { if (!d.plans[m[1]]) { d.plans[m[1]] = {}; } if (!d.plans[m[1]][m[2]]) { d.plans[m[1]][m[2]] = {}; } d.plans[m[1]][m[2]][m[3]] = v; }
      else if (k.indexOf('rc:') === 0) { d.myRecipes[k.slice(3)] = v; }
      else if ((m = k.match(/^sh:(checked|hidden|edits):(.*)$/))) { shop[m[1]][m[2]] = v; hasShop = true; }
      else if (k.indexOf('sh:custom:') === 0) { shop.custom.push(v); hasShop = true; }
      else if ((m = k.match(/^sd:(add|del|cat):(.*)$/))) { d.shopStd[m[1]][m[2]] = v; }
      else if (k.indexOf('fv:') === 0) { d.favs.push(k.slice(3)); }
      else if (k.indexOf('ck:') === 0) { d.cooked[k.slice(3)] = v; }
      else if (k.indexOf('tr:') === 0) { d.trash[k.slice(3)] = v; }
      else if (k.indexOf('st:') === 0) { d.famSet[k.slice(3)] = v; }
    });
    d.events.sort(evCompare);
    if (hasShop) { d.shop = shop; }
    return d;
  }
  function mergeSync(base, ours, theirs, oursWins) {
    const out = {};
    const keys = {};
    [base, ours, theirs].forEach(m => { Object.keys(m).forEach(k => { keys[k] = true; }); });
    Object.keys(keys).forEach(k => {
      const b = base[k];
      const o = ours[k];
      const t = theirs[k];
      let v;
      if (o === t) { v = o; }
      else if (o === b) { v = t; }        // nur das andere Gerät hat geändert
      else if (t === b) { v = o; }        // nur dieses Gerät hat geändert
      else { v = oursWins ? o : t; }      // beide geändert: neuere lokale Eingabe gewinnt (beim ersten Abgleich der Familien-Stand)
      if (v !== undefined) { out[k] = v; }
    });
    return out;
  }
  function sameSync(a, b) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) { return false; }
    for (let i = 0; i < ka.length; i++) { if (a[ka[i]] !== b[ka[i]]) { return false; } }
    return true;
  }
  function applySync(flat) {
    const d = unflattenSync(flat);
    syncApplying = true;
    try {
      store.set(LS.events, d.events);
      store.set(LS.overrides, d.overrides);
      if (d.shop) { store.set(LS.shop, d.shop); } else { store.remove(LS.shop); }
      store.set(LS.plans, d.plans);
      store.set(LS.myRecipes, d.myRecipes);
      store.set(LS.shopStd, d.shopStd);
      store.set(LS.favs, d.favs);
      store.set(LS.cooked, d.cooked);
      store.set(LS.trash, d.trash);
      store.set(LS.famSet, d.famSet);
    } finally { syncApplying = false; }
    const wl = weatherLoc();
    if (wl && `${wl.lat},${wl.lon}` !== weatherFor) { loadWeather(); }
    rebuildRecipes();
    if (state.plan) { migrateOverrides(state.plan); }
    renderAll();
  }

  /* ---------- Netz ---------- */
  async function syncRequest(cfg, method, path, body, cb) {
    try { new URL(cfg.url + path); } catch (e) { cb('Ungültige Supabase-Adresse', 0, ''); return; }
    const headers = { apikey: cfg.key };
    // Klassische anon-Keys (JWT) zusätzlich als Bearer; neue sb_publishable_-Keys nur im apikey-Header
    if (/^eyJ/.test(cfg.key)) { headers.Authorization = `Bearer ${cfg.key}`; }
    if (body != null) {
      headers['Content-Type'] = 'application/json';
      if (!path.includes('/rpc/')) { headers.Prefer = 'return=minimal'; }
    }
    const res = await http(cfg.url + path, { method, headers, body: body == null ? undefined : body });
    cb(res.status ? null : 'offline', res.status, res.text);
  }
  // Promise-Variante: { err, status, text, val }
  function rpc(cfg, fn, args) {
    return new Promise((resolve) => syncRpc(cfg, fn, args, (err, status, text, val) => resolve({ err, status, text, val })));
  }
  function syncErrorText(err, status, text) {
    if (!status) { return ''; }
    if (status === 401 || status === 403) { return `Zugriff verweigert (${status}) – API Key prüfen.`; }
    const msg = syncErrCode(text);
    if (status === 404) { return 'Die Datenbank-Funktionen fehlen (404) – bitte Claude Bescheid geben.'; }
    if (msg === 'ungueltiger_schluessel') { return 'Der Familien-Schlüssel ist ungültig.'; }
    return `Fehler ${status}${msg ? `: ${msg}` : ''}`;
  }

  function scheduleSync() {
    if (!getSyncCfg()) { return; }
    clearTimeout(sync.timer);
    sync.timer = setTimeout(syncNow, 800);
  }
  function syncNow() {
    const cfg = getSyncCfg();
    if (!cfg) { setSyncStatus('off'); return; }
    if (sync.busy) { sync.again = true; return; }
    sync.busy = true; setSyncStatus('busy');

    function fail(err, status, text) {
      sync.busy = false;
      if (!status) { setSyncStatus('offline'); }
      else if (syncErrCode(text) === 'familie_umgezogen') { setSyncStatus('needkey'); }
      else { setSyncStatus('error', syncErrorText(err, status, text)); }
      if (sync.again) { sync.again = false; }   // lokale Änderungen bleiben gespeichert und gehen beim nächsten Abgleich mit
    }
    function done(base) {
      store.set(LS.syncBase, base);
      sync.busy = false; sync.lastOk = Date.now(); store.set(LS.syncLast, sync.lastOk);
      const first = sync.status !== 'ok';
      setSyncStatus('ok');
      if (first && sync.toastOnConnect) { sync.toastOnConnect = false; toast('Geräte-Sync verbunden ✓'); }
      if (sync.again) { sync.again = false; setTimeout(syncNow, 300); }
      archiveSync(cfg);
    }

    (async () => {
      try {
        const got = await rpc(cfg, 'kueche_get', null);
        if (got.err || got.status !== 200) { fail(got.err, got.status, got.text); return; }
        const res = got.val;
        const rowMissing = !res || !res.data || typeof res.data !== 'object';
        const remote = rowMissing ? null : res.data;
        const storedBase = store.get(LS.syncBase, null);
        const ours = flattenSync(syncCollect());
        const theirs = flattenSync(remote);
        const merged = mergeSync(storedBase || {}, ours, theirs, !!storedBase);

        if (!sameSync(merged, ours)) { applySync(merged); }
        if (!rowMissing && sameSync(merged, theirs)) { done(merged); return; }

        const payload = unflattenSync(merged);
        payload.v = 1; payload.updatedAt = new Date().toISOString(); payload.device = deviceName();
        const put = await rpc(cfg, 'kueche_put', { p_data: payload });
        if (put.err || put.status !== 200) { fail(put.err, put.status, put.text); return; }
        done(merged);
      } catch (e) {
        // unerwarteter Fehler: Abgleich nicht „hängen“ lassen – lokale Daten bleiben unverändert gespeichert
        console.error(e);
        fail('Interner Fehler', 500, '');
      }
    })();
  }

  /* ---------- Status & Einstellungen ---------- */
  function setSyncStatus(st, msg) {
    if (st !== 'busy') { sync.status = st; sync.msg = msg || ''; }
    const dot = $('#syncDot');
    if (dot) {
      const s = st === 'busy' ? sync.status : st;
      dot.className = `status-dot${s === 'ok' ? ' ok' : (s === 'offline' || s === 'error' || s === 'needkey') ? ' off' : ''}`;
      dot.hidden = s === 'off';
    }
    const b = $('#syncBtn');
    if (b) { setClass(b, 'spinning', st === 'busy'); b.title = `Geräte-Sync – ${syncStatusText()}`; }
    renderSyncStatus(st === 'busy');
  }
  function syncStatusText(busy) {
    if (busy) { return 'Gleiche ab …'; }
    if (sync.status === 'off') { return 'Nicht eingerichtet – die App speichert alles nur auf diesem Gerät.'; }
    if (sync.status === 'ok') { return `Verbunden ✓ · zuletzt abgeglichen um ${fmtTime(sync.lastOk)}:${pad(new Date(sync.lastOk).getSeconds())} Uhr`; }
    if (sync.status === 'needkey') { return 'Eure Familie nutzt jetzt einen geheimen Familien-Schlüssel. Öffne den Einrichtungs-Link von einem eingerichteten Gerät oder füge ihn unten ein – die Daten auf diesem Gerät bleiben erhalten.'; }
    const stale = sync.lastOk && Date.now() - sync.lastOk > 2 * 864e5
      ? ` Seit ${Math.floor((Date.now() - sync.lastOk) / 864e5)} Tagen kein Abgleich. Kostenlose Supabase-Projekte werden nach einer Woche ohne Zugriffe pausiert – dann im Supabase-Dashboard „Resume project“ wählen.` : '';
    if (sync.status === 'offline') { return `Keine Verbindung – Änderungen bleiben auf diesem Gerät gespeichert und werden automatisch nachgeholt.${stale}`; }
    if (sync.status === 'error') { return (sync.msg || 'Fehler beim Abgleich.') + stale; }
    return 'Verbinde …';
  }
  function renderSyncStatus(busy) {
    const el = $('#syStatus');
    if (!el) { return; }
    el.className = `sync-status s-${busy ? 'busy' : sync.status}`;
    el.textContent = syncStatusText(busy);
    renderFamBox();
  }

  /* ---------- Familien-Einstellungen: Wetter-Ort, eigene Gedanken ---------- */
  let wxFound = [];
  function setFamSet(k, v) { const f = getFamSet(); if (v == null) { delete f[k]; } else { f[k] = v; } store.set(LS.famSet, f); }
  function renderFamSettings() {
    const f = getFamSet();
    const loc = weatherLoc();
    $('#wxNote').innerHTML = (loc ? `Aktuell: <b>${esc(loc.name || (`${loc.lat}, ${loc.lon}`))}</b>` : 'Kein Ort eingestellt – das Wetter bleibt ausgeblendet.') +
      (f.weather ? ' · <button class="link-btn" data-action="wx-reset">Standard aus plan.json</button>' : '');
    $('#wxResults').innerHTML = '';
    const qi = $('#qInput');if (document.activeElement !== qi) { qi.value = (f.quotes || []).join('\n'); }
  }
  async function wxSearch() {
    const q = $('#wxInput').value.trim();
    if (q.length < 2) { toast('Bitte einen Ort eingeben.'); return; }
    $('#wxResults').innerHTML = '<p class="muted">Suche …</p>';
    const res = await http(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=de&format=json&name=${encodeURIComponent(q)}`);
    let r = [];
    try { r = (JSON.parse(res.text).results || []); } catch (e) { r = []; }
    wxFound = r.filter(x => typeof x.latitude === 'number');
    $('#wxResults').innerHTML = res.status !== 200 ? '<p class="muted">Keine Verbindung.</p>' : wxFound.length
      ? wxFound.map((x, i) => `<button class="chip" data-action="wx-pick" data-i="${i}">${bi('', esc(x.name + (x.admin1 ? `, ${x.admin1}` : '') + (x.country_code ? ` (${x.country_code})` : '')))}</button>`).join('')
      : '<p class="muted">Nichts gefunden.</p>';
  }
  function wxPick(i) {
    const x = wxFound[i]; if (!x) { return; }
    setFamSet('weather', { name: x.name, lat: Math.round(x.latitude * 100) / 100, lon: Math.round(x.longitude * 100) / 100 });
    $('#wxInput').value = '';
    renderFamSettings(); loadWeather();
    toast(`Wetter für ${x.name} ✓`);
  }
  function saveQuotes() {
    const lines = $('#qInput').value.split(/\n+/).map(l => l.trim()).filter(Boolean).slice(0, 100);
    setFamSet('quotes', lines.length ? lines : null);
    state.quoteOffset = 0; renderToday();
    toast(lines.length ? `${lines.length} eigene Gedanken gespeichert ✓` : 'Eigene Gedanken entfernt');
  }

  /* ---------- Familien-Schlüssel & Einrichtungs-Link ---------- */
  function newFamKey() {
    const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let out = '';
    let i;
    let arr = null;
    try { arr = new Uint8Array(32); (window.crypto || window.msCrypto).getRandomValues(arr); } catch (e) { arr = null; }
    for (i = 0; i < 32; i++) { out += abc.charAt((arr ? arr[i] : Math.floor(Math.random() * 256)) % abc.length); }
    return out;
  }
  function b64urlEncode(str) { return window.btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64urlDecode(str) { str = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) { str += '='; } return window.atob(str); }
  function setupLink() {
    const c = getSyncCfg();
    if (!c || !c.fam) { return ''; }
    return `${location.href.split('#')[0].split('?')[0]}#setup=${b64urlEncode(JSON.stringify({ u: c.url, k: c.key, f: c.fam }))}`;
  }
  function parseSetup(text) {
    const t = String(text || '').trim();
    const m = t.match(/#setup=([A-Za-z0-9_-]+)/);
    let o = null;
    if (m) {
      try { o = JSON.parse(b64urlDecode(m[1])); } catch (e) { return null; }
      const url = normSyncUrl(o.u);
      const key = String(o.k || '').replace(/\s+/g, '');
      if (!url || !key || keyIsSecret(key) || !famOk(o.f)) { return null; }
      return { url, key, fam: o.f };
    }
    if (famOk(t)) { return { fam: t }; }
    return null;
  }
  function applySetup(o, quiet) {
    const old = getSyncCfg() || store.get(LS.sync, null) || {};
    const cfg = { url: o.url || old.url, key: o.key || old.key, fam: o.fam };
    if (!cfg.url || !cfg.key) { toast('Bitte den kompletten Einrichtungs-Link verwenden – auf diesem Gerät fehlen noch Supabase-Adresse und Schlüssel.', 6000); return false; }
    // gleiches Projekt und vorher die alte Familien-ID: der gemeinsame Stand bleibt die Basis
    if (old.url !== cfg.url || (old.fam && old.fam !== cfg.fam)) { store.remove(LS.syncBase); }
    store.set(LS.sync, cfg);
    sync.status = 'connecting'; sync.toastOnConnect = !quiet;
    if (!quiet) { toast('Familien-Schlüssel übernommen – gleiche ab …'); }
    syncNow();
    return true;
  }
  function handleSetupHash() {
    if (!/^#setup=/.test(location.hash || '')) { return; }
    const o = parseSetup(location.hash);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    if (!o) { toast('Der Einrichtungs-Link ist ungültig oder unvollständig.', 6000); return; }
    applySetup(o, true);
    toast('Dieses Gerät ist jetzt mit eurer Familie verbunden ✓', 5000);
  }
  function createFamKey() {
    const cfg = getSyncCfg();
    if (!cfg) { return; }
    if (!sync.famArmed) {
      sync.famArmed = true; renderFamBox();
      clearTimeout(sync.famTimer); sync.famTimer = setTimeout(() => { sync.famArmed = false; renderFamBox(); }, 5000);
      return;
    }
    sync.famArmed = false; clearTimeout(sync.famTimer);
    const key = newFamKey();
    toast('Lege Familien-Schlüssel an …');
    syncRpc(cfg, 'kueche_claim', { p_new: key }, (err, status, text, val) => {
      if (err || status !== 200 || val !== true) {
        if (syncErrCode(text) === 'familie_umgezogen') { setSyncStatus('needkey'); toast('Ein anderes Gerät hat schon einen Familien-Schlüssel angelegt – bitte dessen Einrichtungs-Link öffnen.', 7000); }
        else { toast(status ? syncErrorText(err, status, text) : 'Keine Verbindung – bitte später nochmal.', 6000); }
        renderFamBox(); return;
      }
      cfg.fam = key; store.set(LS.sync, cfg);
      toast('Familien-Schlüssel angelegt ✓ Jetzt den Einrichtungs-Link an die anderen Geräte schicken.', 7000);
      renderFamBox(); syncNow();
    });
  }
  function shareSetup() {
    const link = setupLink();
    if (!link) { return; }
    if (nativeBridge) { nativePost({ type: 'share', text: link }); return; }
    if (navigator.share) {
      try { navigator.share({ title: 'Küchenplan einrichten', text: 'Einrichtungs-Link für unseren Küchenplan (nur in der Familie teilen):', url: link }); return; } catch (e) { /* weiter mit Kopieren */ }
    }
    copyText(link, 'Einrichtungs-Link kopiert ✓', 'Einrichtungs-Link');
  }
  function showSetupQr() {
    const link = setupLink();
    const box = $('#famQr');
    if (!link || !box) { return; }
    function draw() {
      try {
        const qr = window.qrcode(0, 'M'); qr.addData(link); qr.make();
        box.innerHTML = `${qr.createSvgTag(4, 8)}<p class="muted">Mit der Kamera des anderen Geräts scannen.</p>`;
      } catch (e) { box.innerHTML = '<p class="muted">QR-Code ging nicht – bitte den Link teilen.</p>'; }
    }
    if (window.qrcode) { draw(); return; }
    box.innerHTML = '<p class="muted">QR-Code wird geladen …</p>';
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
    sc.onload = draw;
    sc.onerror = () => { box.innerHTML = '<p class="muted">QR-Code braucht Internet – bitte den Link teilen.</p>'; };
    document.head.appendChild(sc);
  }
  function applyFamInput() {
    const o = parseSetup($('#famInput') ? $('#famInput').value : '');
    if (!o) {
      const v = $('#famInput') ? $('#famInput').value.trim() : '';
      toast(/^(sb_|eyJ)/.test(v) ? 'Das ist der Supabase-Schlüssel, nicht der Familien-Schlüssel. Bitte den Einrichtungs-Link von einem verbundenen Gerät einfügen.' : 'Bitte den Einrichtungs-Link oder den Familien-Schlüssel einfügen.', 7000);
      return;
    }
    applySetup(o);
  }
  function renderFamBox() {
    const el = $('#famBox');
    if (!el) { return; }
    const cfg = getSyncCfg();
    if (!cfg) { el.innerHTML = ''; el.hidden = true; return; }
    el.hidden = false;
    const keep = $('#famInput') ? $('#famInput').value : '';
    const qr = $('#famQr') ? $('#famQr').innerHTML : '';
    let html;
    if (sync.status === 'needkey') {
      html = `<b>Familien-Schlüssel eintragen</b><p class="muted">Einrichtungs-Link (oder nur den Schlüssel) von einem eingerichteten Gerät hier einfügen.</p><div class="fam-row"><input id="famInput" type="text" class="mono" placeholder="https://…#setup=… oder Schlüssel" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn primary" data-action="fam-apply">${bi('check', 'Übernehmen')}</button></div>`;
    } else if (cfg.fam) {
      html = `<b>${ico('check')} Familien-Schlüssel aktiv</b><p class="muted">Nur Geräte mit diesem Schlüssel sehen eure Daten. Neues Gerät verbinden: Link schicken oder QR-Code scannen. Der Link enthält alle Zugangsdaten – nur in der Familie teilen.</p><div class="btn-row"><button class="btn soft" data-action="fam-share">${bi('share', 'Einrichtungs-Link teilen')}</button><button class="btn soft" data-action="fam-qr">${bi('expand', 'QR-Code zeigen')}</button></div><div class="fam-qr" id="famQr"></div>`;
    } else {
      html = `<b>Familien-Schlüssel</b><p class="muted">Noch nicht eingerichtet. Mit einem geheimen Schlüssel kann nur eure Familie auf die Daten zugreifen. Danach öffnet jedes andere Gerät einmal den Einrichtungs-Link.</p><div class="btn-row"><button class="btn ${sync.famArmed ? 'primary confirm' : 'soft'}" data-action="fam-create">${bi('star', sync.famArmed ? 'Jetzt anlegen – sicher?' : 'Familien-Schlüssel anlegen')}</button></div>`;
    }
    el.innerHTML = html;
    if (keep && $('#famInput')) { $('#famInput').value = keep; }
    if (qr && $('#famQr')) { $('#famQr').innerHTML = qr; }
  }
  function openSyncSettings() {
    const c = store.get(LS.sync, null) || {};
    closeTimerPanel();
    $('#syUrl').value = c.url || '';
    $('#syKey').value = c.key || '';
    disarmSyncOff();
    $('#syOffWrap').style.display = getSyncCfg() ? '' : 'none';
    renderSyncStatus(sync.busy);
    renderAmbientSettings();
    updateWakeUI();
    renderFamSettings();
    $('#syncModal').hidden = false;
  }
  function closeSyncSettings() {
    $('#syncModal').hidden = true;
    disarmSyncOff();
    try { if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } } catch (e) { /* egal */ }
  }
  function saveSyncSettings() {
    const url = normSyncUrl($('#syUrl').value);
    const key = $('#syKey').value.replace(/\s+/g, '');
    if (!url) { toast('Bitte die Supabase URL im Format https://xxxx.supabase.co eingeben.', 5000); return; }
    if (!key) { toast('Bitte den API Key eingeben.'); return; }
    if (keyIsSecret(key)) { toast('Das ist ein geheimer Key! Bitte nur den öffentlichen anon- bzw. publishable-Key verwenden.', 7000); return; }
    const old = getSyncCfg();
    if (!old || old.url !== url) { store.remove(LS.syncBase); }  // neues Projekt: Familien-Stand gewinnt beim ersten Abgleich
    store.set(LS.sync, { url, key, fam: old && old.url === url ? old.fam : undefined });
    $('#syUrl').value = url;
    $('#syOffWrap').style.display = '';
    sync.status = 'connecting'; sync.toastOnConnect = true;
    syncNow();
  }
  function disarmSyncOff() {
    sync.offArmed = false; clearTimeout(sync.offTimer);
    const b = $('#syOffBtn'); if (b) { b.className = 'btn danger'; b.innerHTML = bi('x', 'Sync entfernen'); }
  }
  function removeSync() {
    if (!sync.offArmed) {
      sync.offArmed = true;
      const b = $('#syOffBtn'); b.className = 'btn danger confirm'; b.innerHTML = bi('x', 'Wirklich entfernen?');
      clearTimeout(sync.offTimer); sync.offTimer = setTimeout(disarmSyncOff, 4000);
      return;
    }
    store.remove(LS.sync); store.remove(LS.syncBase);
    disarmSyncOff();
    $('#syUrl').value = ''; $('#syKey').value = '';
    $('#syOffWrap').style.display = 'none';
    setSyncStatus('off');
    toast('Sync entfernt – die Daten bleiben auf diesem Gerät erhalten.');
  }

  /* =========================================================
     Ambient-Ruhemodus (automatisch nach X Minuten ohne Berührung oder per Knopf)
     ========================================================= */
  let lastActivity = Date.now();

  var ambientOn = false;
  let ambientMinute = -1;
  function ambientAutoMin() {
    const c = store.get(LS.ambient, null);
    return c && typeof c.auto === 'number' ? c.auto : 2;
  }
  function setAmbientAuto(min) {
    store.set(LS.ambient, { auto: min });
    markActivity();
    renderAmbientSettings();
    toast(min ? `Ruhemodus startet nach ${min} Minuten ohne Berührung.` : 'Ruhemodus startet nicht mehr automatisch.');
  }
  function renderAmbientSettings() {
    const m = ambientAutoMin();
    const bs = $$('#ambSeg button');
    for (let i = 0; i < bs.length; i++) { setClass(bs[i], 'active', +bs[i].getAttribute('data-min') === m); }
    $('#ambNote').textContent = m ? `Startet nach ${m} Minuten ohne Berührung.` : 'Aus – der Bildschirm bleibt bei der App, bis du den Ruhemodus selbst startest.';
  }
  function startAmbientNow() {
    if (alarms.length) { toast('Erst den Timer-Alarm beenden.'); return; }
    if (!$('#syncModal').hidden) { closeSyncSettings(); }
    enterAmbient();
  }
  function markActivity() { lastActivity = Date.now(); }
  function canEnterAmbient() {
    if (ambientOn || state.cookId || alarms.length) { return false; }
    if (!$('#modal').hidden || !$('#evModal').hidden || !$('#shopModal').hidden || !$('#syncModal').hidden || !$('#pickModal').hidden || !$('#schedModal').hidden) { return false; }
    const a = document.activeElement;
    if (a && a !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { return false; }
    return true;
  }
  function checkIdle() {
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
  function exitAmbient() {
    if (!ambientOn) { return; }
    ambientOn = false;
    setThemeColor('#FAF8F5');
    $('#ambient').hidden = true; $('#ambContent').innerHTML = '';
    markActivity();
    if (state.dayIndex !== todayIndex() || state.weekOffset) { state.dayIndex = todayIndex(); state.weekOffset = 0; renderToday(); }
  }
  function ambMeal(slot, id) {
    const r = id && state.recipes[id];
    return `<div class="amb-meal ${slot}"><span class="mh-dish">${ico(r ? dishIcon(r.title) : 'pot')}</span><div><small>${slot === 'lunch' ? 'Mittag' : 'Abend'}</small><span>${r ? esc(r.title) : '– nichts geplant –'}</span></div></div>`;
  }
  function renderAmbient() {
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
    html += `</div><div class="amb-quote"><small>Gedanke der Woche</small>${esc(currentQuote())}</div></div><div class="amb-right">`;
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
  function xmasInfo(now) {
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
  function wreathSVG(lit) {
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
  function updateAmbientPhoto() {
    const p = ambientPhoto();
    const el = $('#ambPhoto');
    setClass($('#ambient'), 'has-photo', !!p);
    if (!p) { el.style.backgroundImage = ''; ambPhotoSrc = null; return; }
    if (ambPhotoSrc !== p.src) {
      ambPhotoSrc = p.src;
      el.style.backgroundImage = `url(${p.src})`;
      el.style.backgroundPosition = p.pos || '50% 50%';
      const img = new Image(); img.src = p.src;   // vorladen, damit der Ruhemodus sofort fertig aussieht
    }
  }
  let xmasOn = null;
  function updateSeason() {
    const x = xmasInfo();
    const on = !!x.on;
    if (on === xmasOn) { return; }
    xmasOn = on;
    setClass(document.body, 'xmas', on);
    $('#snowHome').innerHTML = on ? snowHTML(18, false) : '';
    $('#ambSnow').innerHTML = on ? snowHTML(55, true) : '';
  }

  /* =========================================================
     Status, Uhr & Render
     ========================================================= */
  function updateStatusUI() {
    setClass($('#reloadBtn'), 'spinning', state.loading);
    $('#statusDot').className = `status-dot${state.source === 'network' ? ' ok' : state.source === 'cache' ? ' off' : ''}`;
    const st = planStatusText();
    $('#reloadBtn').title = `Plan neu laden${st ? ` – ${st}` : ''}`;
  }
  function renderAll() { renderToday(); renderWeek(); renderBook(); renderShop(); renderCal(); renderEdit(); updateStatusUI(); if (ambientOn) { renderAmbient(); } }
  function setView(v) {
    if (state.cookId) { closeCook(); }
    closeTimerPanel();
    state.view = v;
    ['today', 'week', 'book', 'shop', 'cal', 'edit'].forEach(n => { setClass(document.body, `v-${n}`, n === v); });
    $$('.view').forEach(s => { s.hidden = s.getAttribute('data-view') !== v; });
    $$('.tab').forEach(t => { const on = t.getAttribute('data-view') === v; setClass(t, 'active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
    if (v === 'shop') { renderShop(); }
    if (v === 'cal') { renderCal(); }
    if (v === 'week') { renderWeek(); }
    window.scrollTo(0, 0);
    if (v === 'today' || v === 'week') { fitDashboard(); }
  }
  function tickClock() {
    const now = new Date();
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
    'ing': function (el) { haptic(8); toggleIng(+el.getAttribute('data-i')); },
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
    'alarm-dismiss': function () { dismissAlarm(false); },
    'alarm-snooze': function () { dismissAlarm(true); },
    'wake': function () { toggleWake(); },
    'wake-set': function (el) { if ((el.getAttribute('data-on') === '1') !== wakeWanted) { toggleWake(); } },
    'reload': function () { loadPlan({ manual: true }); },
    'fullscreen': function () { toggleFullscreen(); },
    'export-copy': function () { copyText(exportText(), 'JSON in die Zwischenablage kopiert ✓', 'plan.json kopieren'); },
    'export-download': function () { downloadExport(); },
    'shop-check': function (el) { haptic(10); shopCheck(el.getAttribute('data-key')); },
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
    'sync-open': function () { openSyncSettings(); },
    'sync-close': function () { closeSyncSettings(); },
    'fam-create': function () { createFamKey(); },
    'wx-search': function () { wxSearch(); },
    'wx-pick': function (el) { wxPick(+el.getAttribute('data-i')); },
    'wx-reset': function () { setFamSet('weather', null); renderFamSettings(); loadWeather(); toast('Wetter-Ort aus plan.json'); },
    'q-save': function () { saveQuotes(); },
    'fam-share': function () { shareSetup(); },
    'fam-qr': function () { showSetupQr(); },
    'fam-apply': function () { applyFamInput(); },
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
      if (isEsc) {
        if (!$('#pickModal').hidden) { closePicker(); }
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
      if ((isEnter || isSpace) && t && t.matches && t.matches('li.step')) { e.preventDefault(); t.click(); }
      if (isEnter && t && (t.id === 'customMin' || t.id === 'customLabel')) { actions['timer-custom'](); }
      if (isEnter && t && t.id === 'shopInput') { e.preventDefault(); shopAdd(); }
    }, false);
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
    window.addEventListener('popstate', () => { if (state.cookId) { hideCook(); } }, false);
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
  try { init(); bootOk(); if (nativeBridge) { postTimersNative(); nativePost({ type: 'wake', on: wakeWanted }); } } catch (e) { console.error(e); if (window.__kuecheBootFail) { window.__kuecheBootFail(); } }
})();

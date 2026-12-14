/* Küchen-App · util.js – Hilfsfunktionen, Datum, Icons, Speicher (localStorage), Toast */

/* ---------- Hilfsfunktionen ---------- */
export function $(sel, root) { return (root || document).querySelector(sel); }
export function $$(sel, root) { return [...(root || document).querySelectorAll(sel)]; }
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC_MAP[c]); }
export function pad(n) { return n < 10 ? `0${n}` : String(n); }
export function hasOwn(o, k) { return Object.hasOwn(o, k); }
export const isArray = Array.isArray;
export function setClass(el, cls, on) { if (el) { el.classList.toggle(cls, !!on); } }
export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
export function firstIndex(arr, fn) { return arr.findIndex(fn); }

const NORM_MAP = { 'ä': 'a', 'ö': 'o', 'ü': 'u', 'ß': 'ss', 'é': 'e', 'è': 'e', 'ê': 'e', 'à': 'a', 'á': 'a', 'â': 'a', 'î': 'i', 'ï': 'i', 'ô': 'o', 'û': 'u', 'ç': 'c', 'ñ': 'n' };
export function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[äöüßéèêàáâîïôûçñ]/g, c => NORM_MAP[c]); }
export function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
export function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) { h = ((h << 5) + h + s.charCodeAt(i)) | 0; } return (h >>> 0).toString(36); }

/* ---------- Datum ---------- */
export const DAYS = [
  { key: 'monday',    de: 'montag',     short: 'Mo', long: 'Montag' },
  { key: 'tuesday',   de: 'dienstag',   short: 'Di', long: 'Dienstag' },
  { key: 'wednesday', de: 'mittwoch',   short: 'Mi', long: 'Mittwoch' },
  { key: 'thursday',  de: 'donnerstag', short: 'Do', long: 'Donnerstag' },
  { key: 'friday',    de: 'freitag',    short: 'Fr', long: 'Freitag' },
  { key: 'saturday',  de: 'samstag',    short: 'Sa', long: 'Samstag' },
  { key: 'sunday',    de: 'sonntag',    short: 'So', long: 'Sonntag' }
];
export const SLOTS = [['lunch', 'Mittag'], ['dinner', 'Abend']];
const WEEKDAY_DOT = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

export function todayIndex() { return (new Date().getDay() + 6) % 7; }
export function isoDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function todayISO() { return isoDate(new Date()); }
export function parseISO(s) { const p = String(s).split('-'); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
export function fmtTime(ts) { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
export function fmtShort(d) { if (typeof d === 'string') { d = parseISO(d); } return `${d.getDate()}.${d.getMonth() + 1}.`; }
export function fmtLong(d) { return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; }
export function fmtTop(d) { return `${WEEKDAY_DOT[d.getDay()]}, ${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]}`; }
export function mondayOfThisWeek() { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate()); d.setDate(d.getDate() - todayIndex()); return d; }
function dateForIndex(i) { const d = mondayOfThisWeek(); d.setDate(d.getDate() + i); return d; }
export function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}
export function isoWeekYear(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  return t.getUTCFullYear();
}
const DAY_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export function addDaysISO(iso, n) { const d = parseISO(iso); d.setDate(d.getDate() + n); return isoDate(d); }
export function mondayOf(d) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export function fmtDayLong(d) { return `${DAY_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}`; }

/* ---------- Icons ---------- */
const ICONS = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6M12 2v3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  swap: '<path d="M3 7h17l-4-4M21 17H4l4 4"/>',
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
  photo: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 4-5 5 5"/>',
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
export function ico(n, cls) { return `<svg class="ic${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`; }

/* ---------- Gericht-Icon aus dem Rezepttitel ---------- */
const DISH_RULES = [
  [/lachs|fisch|forelle|thunfisch|garnele|kabeljau/, 'fish'],
  [/suppe|eintopf/, 'soup'],
  [/risotto|milchreis|reis|bowl|porridge|brei/, 'bowl'],
  [/pasta|nudel|spaghetti|kritharaki|bolognese|lasagne|penne|gnocchi|spatzle|tortellini/, 'pasta'],
  [/ofen|gratin|quiche|auflauf|uberbacken|blech|pizza/, 'oven'],
  [/pfanne|pancake|quesadilla|rosti|omelett|taler|frikadelle|schnitzel|wrap|crepe|puffer/, 'pan']
];
export function dishIcon(title) {
  const t = norm(title);
  for (let i = 0; i < DISH_RULES.length; i++) { if (DISH_RULES[i][0].test(t)) { return DISH_RULES[i][1]; } }
  return 'pot';
}

/* ---------- Speicher ---------- */
export const LS = {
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
  bookView: 'kueche.bookview.v1',   // Rezeptbuch als Kacheln, Fotos oder Liste – nur dieses Gerät
  ambient: 'kueche.ambient.v1',    // { auto: 0 | 2 | 5 | 10 } Minuten bis zum Ruhemodus – nur dieses Gerät
  shopStd: 'kueche.shopstd.v1',    // Standard-Einkauf: { add: {id: Vorlage}, del: {id: true} } – Änderungen gegenüber plan.json
  syncLast: 'kueche.synclast.v1',  // Zeitpunkt des letzten erfolgreichen Abgleichs
  archiv: 'kueche.archiv.v1',      // Einkaufs-Archiv: { list: [Einträge], queue: [cid noch nicht hochgeladen] }
  trash: 'kueche.trash.v1',        // Papierkorb: { 'event:id' | 'recipe:id': { kind, item, ts } } – 30 Tage
  famSet: 'kueche.famset.v1',
  dark: 'kueche.dark.v1',
  tone: 'kueche.tone.v1',          // Timer-Ton (nur dieses Gerät)
  syncHint: 'kueche.synchint.v1'   // Hinweis „nicht verbunden“ ausgeblendet bis (Zeitstempel) – nur dieses Gerät           // dunkles Design: 'off' | 'auto' (21–6 Uhr) | 'on' – nur dieses Gerät       // Familien-Einstellungen: { weather: {name, lat, lon}, quotes: [...] } – synchronisiert
};
export const store = {
  get(k, def) {
    try { const v = window.localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  },
  set(k, v) {
    try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn('localStorage nicht verfügbar', e); }
    // Änderungen an Terminen, Einkaufsliste und Plan-Anpassungen automatisch mit Supabase abgleichen
    if (SYNC_WATCH[k] && !storeHooks.applying) { storeHooks.changed(); }
  },
  remove(k) { try { window.localStorage.removeItem(k); } catch (e) { /* egal */ } }
};
export const SYNC_WATCH = {};
// Der Abgleich (sync) meldet sich hier an; so hängt der Speicher von keinem anderen Teil der App ab
export const storeHooks = { applying: false, changed() {} };
SYNC_WATCH[LS.events] = true;
SYNC_WATCH[LS.shop] = true;
SYNC_WATCH[LS.overrides] = true;
SYNC_WATCH[LS.plans] = true;
SYNC_WATCH[LS.myRecipes] = true;
SYNC_WATCH[LS.shopStd] = true;
SYNC_WATCH[LS.favs] = true;
SYNC_WATCH[LS.cooked] = true;
SYNC_WATCH[LS.trash] = true;
SYNC_WATCH[LS.famSet] = true;
export function getFamSet() { const f = store.get(LS.famSet, null); return (f && typeof f === 'object' && !isArray(f)) ? f : {}; }

/* ---------- Toast ---------- */
let toastTimer = null;
export function toast(msg, ms) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); }, ms || 3400);
}
